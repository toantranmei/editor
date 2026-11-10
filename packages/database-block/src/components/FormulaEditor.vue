<script setup lang="ts">
/**
 * Formula editor (Notion's "Edit formula"): the expression, its check (valid / the error with the part of the
 * expression it is about highlighted / result type, from `validateFormula`), suggestions for the word at the cursor,
 * and a catalog to insert from: the properties (`prop("Name")`) and the functions of the formula language
 * (formula-catalog.ts), each with its signature and an example. Filter the catalog by typing in its search.
 */
import { computed, ref } from 'vue'
import { useDb } from '../context'
import { FORMULA_FUNCTIONS, FORMULA_GROUPS, suggestFormulaFunctions, type FormulaFunction } from '../formula-catalog'
import type { FormulaCheck } from '../types'
import PropIcon from './PropIcon.vue'

const props = defineProps<{ modelValue?: string, check: FormulaCheck | null, checking: boolean, selfId?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const db = useDb()
const m = computed(() => db.m.value)
const area = ref<HTMLTextAreaElement | null>(null)
const query = ref('')
const hover = ref<{ sig: string, example: string } | null>(null)
/** Where the cursor is in the expression (suggestions read the word before it). */
const caret = ref<number | null>(null)

const q = computed(() => query.value.trim().toLowerCase())
const propItems = computed(() => db.props.value.filter(p => p.id !== props.selfId && (!q.value || p.name.toLowerCase().includes(q.value))))
const fnGroups = computed(() => FORMULA_GROUPS
  .map(group => ({ group, list: FORMULA_FUNCTIONS.filter(f => f.group === group && (!q.value || f.name.toLowerCase().includes(q.value))) }))
  .filter(g => g.list.length))

/** Inside an open text literal (an odd number of unescaped `"` before the cursor). */
const inString = (text: string) => (text.match(/(?<!\\)"/g)?.length ?? 0) % 2 === 1
/** The identifier being typed just before the cursor (after a `.` too: `prop("Due").week|`); words may have any
 * letters (`việc`), and nothing is suggested inside a text literal. */
const word = computed(() => {
  const v = props.modelValue ?? ''
  const at = caret.value ?? v.length
  if (inString(v.slice(0, at))) return null
  const match = /[\p{L}_][\p{L}\p{N}\p{M}_]*$/u.exec(v.slice(0, at))
  return match ? { text: match[0], start: at - match[0].length, end: at } : null
})
const suggestions = computed(() => (word.value ? suggestFormulaFunctions(word.value.text) : []))

function setValue(next: string, cursor: number) {
  emit('update:modelValue', next)
  caret.value = cursor
  requestAnimationFrame?.(() => {
    area.value?.focus()
    area.value?.setSelectionRange(cursor, cursor)
  })
}
/** Inserts at the cursor (a function: its name and parentheses, the cursor inside). */
function insert(text: string, back = 0) {
  const el = area.value
  const v = props.modelValue ?? ''
  const start = el?.selectionStart ?? v.length
  const end = el?.selectionEnd ?? v.length
  setValue(v.slice(0, start) + text + v.slice(end), start + text.length - back)
}
const insertOf = (f: FormulaFunction) => f.insert ?? { text: `${f.name}()`, back: 1 }
/** A suggestion replaces the word being typed. */
function complete(f: FormulaFunction) {
  const w = word.value
  const v = props.modelValue ?? ''
  if (!w) return insertFn(f)
  const { text, back } = insertOf(f)
  setValue(v.slice(0, w.start) + text + v.slice(w.end), w.start + text.length - back)
}
/** A one-word name goes in bare (`Price`), any other as `prop("Name")` (the formula language reads both). */
const propRef = (name: string) => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) && !FORMULA_FUNCTIONS.some(f => f.name === name) ? name : `prop("${name}")`)
const insertFn = (f: FormulaFunction) => {
  const { text, back } = insertOf(f)
  insert(text, back)
}
const onInput = (event: Event) => {
  const el = event.target as HTMLTextAreaElement
  caret.value = el.selectionStart
  emit('update:modelValue', el.value)
}
const typeLabel = computed(() => (props.check?.ok && props.check.type ? m.value.formulaTypes[props.check.type] ?? props.check.type : null))

/** The error and the part of the expression it is about: [before, the part, after] (a one-character mark at the end
 * when the error points past the text, as an unfinished expression does). */
const failure = computed(() => (props.check && !props.check.ok ? props.check : null))
/** The error is in another formula this one reads: its name (its offsets are not this expression's). */
const otherFormula = computed(() => {
  const id = failure.value?.propId
  if (!id || id === props.selfId) return null
  return db.props.value.find(p => p.id === id)?.name ?? id
})
const span = computed(() => {
  const f = failure.value
  if (!f || f.position === undefined || otherFormula.value) return null
  const v = props.modelValue ?? ''
  const start = Math.max(0, Math.min(f.position, v.length))
  const end = Math.max(start, Math.min(f.end ?? start + 1, v.length))
  return { start, end, parts: [v.slice(0, start), v.slice(start, end) || ' ', v.slice(end)] as const }
})
const where = computed(() => {
  if (otherFormula.value) return m.value.formulaErrorIn.replace('{name}', otherFormula.value)
  return span.value ? m.value.formulaErrorAt.replace('{start}', String(span.value.start)).replace('{end}', String(span.value.end)) : ''
})
</script>

<template>
  <div class="me-db-formula-editor" data-formula-editor>
    <textarea
      ref="area"
      :value="modelValue"
      class="me-input me-db-formula"
      spellcheck="false"
      :placeholder="m.formulaPlaceholder"
      :aria-label="m.formula"
      :aria-invalid="check?.ok === false || undefined"
      @input="onInput"
      @click="caret = ($event.target as HTMLTextAreaElement).selectionStart"
      @keyup="caret = ($event.target as HTMLTextAreaElement).selectionStart"
    />
    <div class="me-db-formula-status">
      <span v-if="checking" class="me-db-hint">{{ m.formulaChecking }}</span>
      <span v-else-if="failure" class="me-db-error" role="alert">{{ failure.error }}<template v-if="where"> ({{ where }})</template></span>
      <span v-else-if="check?.ok" class="me-db-hint is-ok">{{ m.formulaOk }}</span>
      <span v-if="typeLabel" class="me-db-menu-value" data-formula-type>{{ m.formulaType }}: {{ typeLabel }}</span>
    </div>
    <code v-if="!checking && span" class="me-db-mono me-db-formula-where" data-formula-where>{{ span.parts[0] }}<mark class="me-db-formula-mark" data-formula-error-span>{{ span.parts[1] }}</mark>{{ span.parts[2] }}</code>
    <div v-if="suggestions.length" class="me-db-formula-suggest" role="listbox" :aria-label="m.formulaSuggestions">
      <span class="me-menu-label">{{ m.formulaSuggestions }}</span>
      <button v-for="f in suggestions" :key="f.name" type="button" class="me-menu-item" role="option" :aria-selected="false" :data-suggest-fn="f.name" :title="f.sig" @mousedown.prevent @click="complete(f)" @mouseenter="hover = f">
        <span class="me-menu-title me-db-mono">{{ f.name }}</span>
        <span class="me-db-hint me-db-mono">{{ f.sig }}</span>
      </button>
    </div>
    <div class="me-db-formula-catalog">
      <div class="me-db-formula-list">
        <input v-model="query" class="me-input" :placeholder="m.searchFormula" :aria-label="m.searchFormula" data-formula-search>
        <div class="me-menu-label">{{ m.properties }}</div>
        <button v-for="p in propItems" :key="p.id" type="button" class="me-menu-item" :data-insert-prop="p.id" @click="insert(propRef(p.name))" @mouseenter="hover = { sig: `prop(&quot;${p.name}&quot;)`, example: '' }">
          <PropIcon :type="p.type" /><span class="me-menu-title">{{ p.name }}</span>
        </button>
        <template v-for="g in fnGroups" :key="g.group">
          <div class="me-menu-label">{{ m.formulaGroups[g.group] ?? g.group }}</div>
          <button v-for="f in g.list" :key="f.name" type="button" class="me-menu-item" :data-insert-fn="f.name" @click="insertFn(f)" @mouseenter="hover = f">
            <span class="me-menu-title me-db-mono">{{ f.name }}</span>
          </button>
        </template>
      </div>
      <div class="me-db-formula-doc" aria-live="polite">
        <template v-if="hover">
          <code class="me-db-mono">{{ hover.sig }}</code>
          <template v-if="hover.example">
            <span class="me-menu-label">{{ m.example }}</span>
            <code class="me-db-mono">{{ hover.example }}</code>
          </template>
        </template>
        <span v-else class="me-db-hint">{{ m.formulaHelp }}</span>
      </div>
    </div>
  </div>
</template>
