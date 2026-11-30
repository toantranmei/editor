<script setup lang="ts">
/**
 * Creates a property ("+" in the table header, "Insert left / right") or edits one's settings: name, description,
 * number format, options, date format, formula (checked with the optional `validateFormula`), relation / rollup, ID
 * prefix, button label and actions.
 *
 * A new property opens as Notion's "+" menu: its name over the header row, then the types in two columns (basic,
 * advanced, automatic). Picking a type creates the property and closes the menu; it is set up later from its column
 * menu. Only a type that cannot be created yet (a rollup with no relation to roll up) shows its settings, with Save.
 */
import { Check } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { normalizeActions } from '../actions'
import { useDb } from '../context'
import type { DateDisplay, FormulaCheck, NumberFormat, Prop, PropConfig, PropType, RollupFn, SelectOption } from '../types'
import { clone, CREATABLE_TYPES, OPTION_TYPES, placeColumn, positionAfter, uuidv7 } from '../util'
import ActionEditor from './ActionEditor.vue'
import DbPopover from './DbPopover.vue'
import FormulaEditor from './FormulaEditor.vue'
import NumberShowAs from './NumberShowAs.vue'
import OptionsList from './OptionsList.vue'
import PropIcon from './PropIcon.vue'

const props = defineProps<{
  anchor: HTMLElement | DOMRect | null
  prop?: Prop
  initialType?: PropType
  /** New property: put it next to this column of the current view ("Insert left / right"). */
  place?: { next: string, side: 'left' | 'right' } | null
}>()
const emit = defineEmits<{ close: [], saved: [prop: Prop] }>()

const db = useDb()
const m = computed(() => db.m.value)
/** The property being edited: the one given, or the new one once its type is picked. */
const current = ref<Prop | undefined>(props.prop)
const editing = computed(() => !!current.value)
const type = ref<PropType>(props.prop?.type ?? props.initialType ?? 'text')
const name = ref(props.prop?.name ?? '')
const config = ref<PropConfig>(clone(props.prop?.config) ?? {})
// A button's steps are saved in the shared schema (older ones are rewritten with the next save).
if (props.prop?.type === 'button' && config.value.actions) config.value.actions = normalizeActions(config.value.actions, db.databaseId)
/** New property: its type is picked (the settings show instead of the type list). */
const picked = ref(!!props.prop || !!props.initialType)
const nameInput = ref<HTMLInputElement | null>(null)
onMounted(() => nextTick(() => {
  const el = nameInput.value
  if (!el) return
  el.focus({ preventScroll: true })
  el.setSelectionRange(el.value.length, el.value.length)
}))

const NUMBER_FORMATS: NumberFormat[] = ['number', 'percent', 'currency']
const DATE_FORMATS: DateDisplay[] = ['full', 'short', 'dmy', 'mdy', 'ymd', 'relative']
/** Currencies Intl formats (Notion's list, most used first). */
const CURRENCIES = ['VND', 'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW', 'SGD', 'THB', 'HKD', 'TWD', 'AUD', 'CAD', 'NZD', 'CHF', 'INR', 'IDR', 'MYR', 'PHP', 'BRL', 'MXN', 'RUB', 'TRY', 'ZAR', 'SEK', 'NOK', 'DKK', 'PLN', 'AED', 'SAR']
const SHOW_AS = ['number', 'bar', 'ring'] as const
const ROLLUP_FNS: RollupFn[] = ['count', 'count_values', 'sum', 'avg', 'min', 'max', 'median', 'percent_checked', 'show_original', 'earliest', 'latest', 'range']

function defaultsFor(t: PropType): PropConfig {
  switch (t) {
    case 'number': return { format: 'number' }
    case 'select': case 'multi_select': return { options: [] }
    case 'status': {
      const options: SelectOption[] = [
        { id: uuidv7(), name: 'Not started', color: 'gray' },
        { id: uuidv7(), name: 'In progress', color: 'blue' },
        { id: uuidv7(), name: 'Done', color: 'green' },
      ]
      return { options, groups: [
        { id: uuidv7(), name: 'To-do', option_ids: [options[0]!.id] },
        { id: uuidv7(), name: 'In progress', option_ids: [options[1]!.id] },
        { id: uuidv7(), name: 'Complete', option_ids: [options[2]!.id] },
      ] }
    }
    case 'date': return { time: false }
    case 'relation': return { database_id: db.databaseId }
    // Rolls up the first relation, if any (the rollup can't be created without one).
    case 'rollup': return { fn: 'count', relation_prop_id: db.props.value.find(p => p.type === 'relation')?.id }
    case 'formula': return { expression: '' }
    case 'button': return { actions: [] }
    default: return {}
  }
}
watch(type, (t) => {
  if (!editing.value && !picked.value) config.value = defaultsFor(t)
})
if (!editing.value) config.value = defaultsFor(type.value)

// ── Formula check ──
const check = ref<FormulaCheck | null>(null)
const checking = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0
// Again when `replace_literal` changes ("Use regex"): the same expression may then mean something else.
watch([() => config.value.expression, () => config.value.replace_literal], ([expr]) => {
  if (type.value !== 'formula' || !db.source.validateFormula) return
  clearTimeout(timer)
  checking.value = true
  timer = setTimeout(async () => {
    const mine = ++seq
    try {
      // With the property: a host checks the formula as it computes it (its config may change the meaning).
      const res = await db.source.validateFormula!(expr ?? '', { id: current.value?.id, config: clone({ ...config.value }) })
      if (mine === seq) check.value = res
    }
    catch (error) {
      if (mine === seq) check.value = { ok: false, error: String(error) }
    }
    finally {
      if (mine === seq) checking.value = false
    }
  }, 250)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))

/** An older formula (saved before regex patterns) keeps `replace` / `replaceAll` patterns plain text
 * (`config.replace_literal`, set by the host): "Use regex" turns that off. `false`, not removed: a host keeps a flag
 * that a write leaves out. The check above runs again with it. */
function useRegex() {
  config.value = { ...config.value, replace_literal: false }
}

const relationProps = computed(() => db.props.value.filter(p => p.type === 'relation'))
const rollupRelation = computed(() => db.props.value.find(p => p.id === config.value.relation_prop_id))
const rollupTargetsHere = computed(() => !rollupRelation.value || !rollupRelation.value.config?.database_id || rollupRelation.value.config.database_id === db.databaseId)
// Relation: databases to pick from (source.searchDatabases), the current one first.
const dbQuery = ref('')
const dbResults = ref<Array<{ id: string, title: string, icon?: string | null, path?: string }>>([])
let dbSeq = 0
watch([dbQuery, type], async () => {
  if (type.value !== 'relation' || !db.source.searchDatabases) return
  const mine = ++dbSeq
  try {
    const list = await db.source.searchDatabases(dbQuery.value.trim())
    if (mine !== dbSeq) return
    const self = list.find(d => d.id === db.databaseId)
    dbResults.value = self ? [self, ...list.filter(d => d.id !== db.databaseId)] : list
  }
  catch (error) {
    db.report(error)
  }
}, { immediate: true })
// Rollup over a relation to another database: that database's properties (source.propsOf).
const targetProps = ref<Prop[]>([])
watch(() => rollupRelation.value?.config?.database_id, async (id) => {
  targetProps.value = []
  if (!id || id === db.databaseId || !db.source.propsOf) return
  try {
    targetProps.value = await db.source.propsOf(id)
  }
  catch (error) {
    db.report(error)
  }
}, { immediate: true })
const valid = computed(() => {
  if (!name.value.trim()) return false
  if (type.value === 'formula' && check.value && !check.value.ok) return false
  if (type.value === 'rollup' && !config.value.relation_prop_id) return false
  return true
})

// An existing property saves as it is edited (like Notion); a new one is created with Save.
let saveTimer: ReturnType<typeof setTimeout> | undefined
watch([name, config], () => {
  if (!editing.value) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => save(false), 300)
}, { deep: true })
function close() {
  if (editing.value && saveTimer) {
    clearTimeout(saveTimer)
    save(false)
  }
  emit('close')
}
onBeforeUnmount(() => clearTimeout(saveTimer))
function patchConfig(patch: Partial<PropConfig>) {
  const next: PropConfig = { ...config.value, ...patch }
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k]
  config.value = next
}

function save(andClose = true) {
  saveTimer = undefined
  if (!valid.value) return false
  const c: PropConfig = { ...config.value }
  if (type.value === 'formula' && check.value?.ok && check.value.type) c.result_type = check.value.type
  const all = db.props.value
  const before = current.value
  const prop: Prop = before
    ? { ...before, name: name.value.trim(), type: type.value, config: c }
    : { id: uuidv7(), name: name.value.trim(), type: type.value, position: positionAfter(all[all.length - 1]?.position), config: c }
  if (!Object.keys(c).length) delete prop.config
  db.source.upsertProp(prop)
  current.value = prop
  // A new property shows up in the current view (next to a column when inserted from its menu).
  const view = db.view.value
  if (!before && view && props.place) db.updateView({ visible: placeColumn(view, db.props.value, prop.id, props.place.next, props.place.side) })
  else if (!before && view?.config.visible) db.updateView({ visible: [...view.config.visible, prop.id] })
  if (!before) emit('saved', prop)
  if (andClose) emit('close')
  return true
}

/** Notion's "+" menu: the types in groups, as it orders them. */
const TYPE_GROUPS: PropType[][] = ([
  ['text', 'number', 'select', 'multi_select', 'status', 'date', 'person', 'files', 'checkbox', 'url', 'phone', 'email'],
  ['relation', 'rollup', 'formula', 'button', 'unique_id'],
  ['created_time', 'last_edited_time', 'created_by', 'last_edited_by'],
] as PropType[][]).map(g => g.filter(t => CREATABLE_TYPES.includes(t)))

/** "+" menu: creates the property with the picked type and closes (Notion). */
function pick(t: PropType) {
  type.value = t
  config.value = defaultsFor(t)
  if (!name.value.trim()) name.value = m.value.types[t] ?? t
  // The formula check isn't done yet: an empty formula is valid.
  if (t === 'formula') check.value = null
  if (save()) return
  // Can't be created as it is (a rollup with nothing to roll up): its settings, with Save.
  picked.value = true
  nextTick(() => nameInput.value?.focus({ preventScroll: true }))
}
</script>

<template>
  <DbPopover :anchor="anchor" :scope="db.scope.value" :placement="picked ? 'below' : 'over'" :label="current?.name ?? m.addProperty" @close="close">
    <!-- "+" (Notion): the name over the header row, then the types in two columns; picking one creates it. -->
    <div v-if="!picked" class="me-db-new-prop" role="menu" :aria-label="m.addProperty" data-new-prop>
      <div class="me-db-new-prop-name">
        <input
          ref="nameInput"
          v-model="name"
          class="me-db-new-prop-input"
          :placeholder="m.propertyNamePlaceholder"
          :aria-label="m.propertyName"
          data-prop-name
          @keydown.enter.prevent="pick('text')"
        >
      </div>
      <div class="me-menu-label">{{ m.selectType }}</div>
      <template v-for="(group, i) in TYPE_GROUPS" :key="i">
        <div v-if="i" class="me-db-separator" role="separator" />
        <div class="me-db-new-prop-types">
          <button
            v-for="t in group"
            :key="t"
            type="button"
            role="menuitem"
            class="me-menu-item"
            :data-type="t"
            @click="pick(t)"
          >
            <PropIcon :type="t" /><span class="me-menu-title">{{ m.types[t] }}</span>
          </button>
        </div>
      </template>
    </div>
    <form v-else class="me-db-menu me-db-prop-editor" @submit.prevent="save()">
      <label class="me-db-field">
        <span class="me-menu-label">{{ m.propertyName }}</span>
        <input ref="nameInput" v-model="name" class="me-input" :aria-label="m.propertyName" data-prop-name>
      </label>
      <label class="me-db-field">
        <span class="me-menu-label">{{ m.propertyDescription }}</span>
        <input :value="config.description ?? ''" class="me-input" :placeholder="m.propertyDescriptionHint" data-setting="description" @input="patchConfig({ description: ($event.target as HTMLInputElement).value || undefined })">
      </label>

      <template v-if="type === 'number'">
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.numberFormat }}</span>
          <select v-model="config.format" class="me-input me-db-select">
            <option v-for="f in NUMBER_FORMATS" :key="f" :value="f">{{ m.numberFormats[f] }}</option>
          </select>
        </label>
        <label v-if="config.format === 'currency'" class="me-db-field">
          <span class="me-menu-label">{{ m.currency }}</span>
          <select :value="config.currency ?? 'VND'" class="me-input me-db-select" data-setting="currency" @change="patchConfig({ currency: ($event.target as HTMLSelectElement).value })">
            <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.decimals }}</span>
          <input :value="config.decimals ?? ''" type="number" min="0" max="10" class="me-input" @input="config.decimals = ($event.target as HTMLInputElement).value === '' ? undefined : Number(($event.target as HTMLInputElement).value)">
        </label>
        <NumberShowAs :config="config" @change="patchConfig" />
      </template>

      <div v-else-if="OPTION_TYPES.has(type)" class="me-db-field">
        <OptionsList :config="config" :status="type === 'status'" @change="patchConfig" />
      </div>

      <template v-else-if="type === 'date'">
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.dateFormat }}</span>
          <select v-model="config.format" class="me-input me-db-select">
            <option :value="undefined">–</option>
            <option v-for="f in DATE_FORMATS" :key="f" :value="f">{{ m.dateFormats[f] }}</option>
          </select>
        </label>
        <label class="me-db-toggle-row">
          <span>{{ m.includeTime }}</span>
          <input v-model="config.time" type="checkbox" class="me-db-switch">
        </label>
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.timeFormat }}</span>
          <select :value="config.hour12 ? '12' : '24'" class="me-input me-db-select" data-setting="hour12" @change="patchConfig({ hour12: ($event.target as HTMLSelectElement).value === '12' || undefined })">
            <option value="24">{{ m.hour24 }}</option>
            <option value="12">{{ m.hour12 }}</option>
          </select>
        </label>
      </template>

      <label v-else-if="type === 'person' || type === 'files'" class="me-db-field">
        <span class="me-menu-label">{{ m.relationLimit }}</span>
        <select class="me-input me-db-select" data-setting="limit" :value="config.limit === 1 ? '1' : ''" @change="patchConfig({ limit: ($event.target as HTMLSelectElement).value === '1' ? 1 : undefined })">
          <option value="">{{ m.noLimit }}</option>
          <option value="1">{{ type === 'person' ? m.onePerson : m.oneFile }}</option>
        </select>
      </label>

      <label v-else-if="type === 'url'" class="me-db-toggle-row">
        <span>{{ m.showFullUrl }}</span>
        <input type="checkbox" class="me-db-switch" data-setting="full_url" :checked="config.full_url !== false" @change="patchConfig({ full_url: ($event.target as HTMLInputElement).checked ? undefined : false })">
      </label>

      <div v-else-if="type === 'formula'" class="me-db-field">
        <span class="me-menu-label">{{ m.formula }}</span>
        <FormulaEditor v-model="config.expression" :check="check" :checking="checking" :self-id="current?.id" />
        <div v-if="config.replace_literal === true" class="me-db-formula-legacy" role="note" data-formula-legacy>
          <span class="me-db-hint">{{ m.formulaLegacyReplace }}</span>
          <button type="button" class="me-btn" data-action="formula-use-regex" @click="useRegex">{{ m.formulaUseRegex }}</button>
        </div>
      </div>

      <template v-else-if="type === 'relation'">
        <div v-if="db.source.searchDatabases" class="me-db-field" data-setting="relation_db">
          <span class="me-menu-label">{{ m.relationDatabase }}</span>
          <input v-model="dbQuery" class="me-input" :placeholder="m.searchDatabases" :aria-label="m.searchDatabases" data-db-search>
          <div class="me-db-db-list me-popover-scroll" role="listbox" :aria-label="m.relationDatabase">
            <button
              v-for="d in dbResults"
              :key="d.id"
              type="button"
              class="me-menu-item"
              role="option"
              :aria-selected="config.database_id === d.id"
              :data-db="d.id"
              @click="config.database_id = d.id"
            >
              <span class="me-db-db-icon" aria-hidden="true">{{ d.icon || '🗄' }}</span>
              <span class="me-menu-title">{{ d.id === db.databaseId ? `${d.title} (${m.thisDatabase})` : d.title }}<span v-if="d.path" class="me-db-hint"> · {{ d.path }}</span></span>
              <Check v-if="config.database_id === d.id" class="me-db-menu-end" />
            </button>
          </div>
        </div>
        <label v-else class="me-db-field">
          <span class="me-menu-label">{{ m.relationDatabase }}</span>
          <input v-model="config.database_id" class="me-input" :placeholder="m.thisDatabase" :aria-label="m.relationDatabase">
        </label>
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.relationLimit }}</span>
          <select class="me-input me-db-select" data-setting="limit" :value="config.limit === 1 ? '1' : ''" @change="patchConfig({ limit: ($event.target as HTMLSelectElement).value === '1' ? 1 : undefined })">
            <option value="">{{ m.noLimit }}</option>
            <option value="1">{{ m.onePage }}</option>
          </select>
        </label>
        <label class="me-db-toggle-row">
          <span>{{ m.twoWay }}</span>
          <input type="checkbox" class="me-db-switch" :checked="!!config.two_way_prop_id" @change="config.two_way_prop_id = ($event.target as HTMLInputElement).checked ? uuidv7() : undefined">
        </label>
      </template>

      <template v-else-if="type === 'rollup'">
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.rollupRelation }}</span>
          <select v-model="config.relation_prop_id" class="me-input me-db-select">
            <option v-for="p in relationProps" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.rollupTarget }}</span>
          <select v-if="rollupTargetsHere || targetProps.length" v-model="config.target_prop_id" class="me-input me-db-select" data-setting="target">
            <option v-for="p in (rollupTargetsHere ? db.props.value : targetProps)" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <input v-else v-model="config.target_prop_id" class="me-input">
        </label>
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.rollupFn }}</span>
          <select v-model="config.fn" class="me-input me-db-select">
            <option v-for="f in ROLLUP_FNS" :key="f" :value="f">{{ m.rollupFns[f] }}</option>
          </select>
        </label>
      </template>

      <template v-else-if="type === 'button'">
        <label class="me-db-field">
          <span class="me-menu-label">{{ m.buttonLabel }}</span>
          <input :value="config.label ?? ''" class="me-input" :placeholder="name || m.types.button" data-setting="button_label" @input="patchConfig({ label: ($event.target as HTMLInputElement).value || undefined })">
        </label>
        <div class="me-db-field" data-setting="button_actions">
          <span class="me-menu-label">{{ m.actionsLabel }}</span>
          <ActionEditor :actions="config.actions ?? []" kind="button" @change="actions => patchConfig({ actions })" />
        </div>
      </template>

      <label v-else-if="type === 'unique_id'" class="me-db-field">
        <span class="me-menu-label">{{ m.prefix }}</span>
        <input v-model="config.prefix" class="me-input" placeholder="TASK">
      </label>

      <div v-if="!editing" class="me-db-actions">
        <button type="button" class="me-btn" @click="emit('close')">{{ m.cancel }}</button>
        <button type="submit" class="me-btn me-btn--primary" :disabled="!valid">{{ m.save }}</button>
      </div>
      <div v-else class="me-db-actions">
        <button type="button" class="me-btn me-btn--primary" data-done @click="close">{{ m.done }}</button>
      </div>
    </form>
  </DbPopover>
</template>
