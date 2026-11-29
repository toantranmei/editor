<script setup lang="ts">
/**
 * Node view of `databaseView`: resolves the database's `DatabaseSource` (cached per id) and shows it inline, or as a
 * link row for a full-page database (`inline: false`).
 */
import { Database } from '@lucide/vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { useEditable, useScope } from '@toantranmei/editor'
import { computed, onBeforeUnmount, onMounted, provide, shallowRef, watch } from 'vue'
import ViewSkeleton from './components/ViewSkeleton.vue'
import { layouts } from './layout'
import { DatabaseView, loadingLayoutKey, loadingTextKey, reservedHeights } from './lazy'
import { databaseMessages } from './messages'
import { resolveSource } from './sources'
import type { DatabaseBlockOptions, DatabaseSource } from './types'

const props = defineProps(nodeViewProps)
const options = computed(() => props.extension.options as DatabaseBlockOptions)
const databaseId = computed(() => (props.node.attrs.databaseId as string | null) || null)
const inline = computed(() => props.node.attrs.inline !== false)
const locale = computed(() => (props.editor.storage.meiConfig?.locale ?? 'vi') as 'vi' | 'en' | 'zh')
const m = computed(() => databaseMessages(locale.value, options.value.messages))
provide(loadingTextKey, computed(() => m.value.loading))
const scope = useScope(() => props.editor)
const editable = useEditable(props.editor)

const source = shallowRef<DatabaseSource | null>(null)
const state = shallowRef<'loading' | 'ready' | 'missing'>('loading')
let seq = 0
watch([databaseId, () => options.value.source], async ([id, factory]) => {
  const mine = ++seq
  source.value = null
  if (!id || !factory) {
    state.value = 'missing'
    return
  }
  state.value = 'loading'
  try {
    const s = await resolveSource(factory, id)
    if (mine !== seq) return
    source.value = s
    state.value = 'ready'
  }
  catch (error) {
    if (mine !== seq) return
    state.value = 'missing'
    if (options.value.onError) options.value.onError(error)
    else console.error('[database-block]', error)
  }
}, { immediate: true })

// --- Placeholder size: the last rendered height of this database view (this session), else a typical table ---
const ui = shallowRef<HTMLElement | null>(null)
const heightKey = computed(() => `${databaseId.value}:${(props.node.attrs.viewId as string | null) ?? ''}`)
/** The layout it had last time: its skeleton while it loads. */
const lastLayout = computed(() => (inline.value ? layouts.get(heightKey.value)?.type : undefined))
provide(loadingLayoutKey, lastLayout)
const reservedStyle = computed(() => {
  const h = inline.value ? reservedHeights.get(heightKey.value) : undefined
  return h ? { '--me-db-reserved-height': `${h}px` } : undefined
})
let observer: ResizeObserver | null = null
onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !ui.value) return
  observer = new ResizeObserver(() => {
    const el = ui.value
    // Only a fully rendered view counts (no loading placeholder inside).
    if (!el || !inline.value || state.value !== 'ready' || el.querySelector('.is-loading, .me-db-loading')) return
    if (el.offsetHeight > 0) reservedHeights.set(heightKey.value, el.offsetHeight)
  })
  observer.observe(ui.value)
})
onBeforeUnmount(() => observer?.disconnect())

function setView(viewId: string) {
  if (props.editor.isEditable && viewId !== props.node.attrs.viewId) props.updateAttributes({ viewId })
}
/** The views a linked database block lists (null: the database's own views). */
const blockViews = computed(() => {
  const v = props.node.attrs.views as unknown
  return Array.isArray(v) && v.length ? v.filter((id): id is string => typeof id === 'string') : null
})
function setViews(views: string[]) {
  if (props.editor.isEditable) props.updateAttributes({ views })
}
const linkTitle = computed(() => source.value?.meta.value?.title?.trim() || m.value.untitled)
/**
 * A mousedown inside the database UI would move the document selection into the (non-editable) node, which the
 * editor turns into a selection of the whole block. Keep the selection where it is and focus the control instead.
 * Text fields, selects and draggable parts (row / column / card drag) keep their default behavior.
 */
function onMouseDown(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target || e.button !== 0) return
  const ui = e.currentTarget as HTMLElement
  // Text fields and drag sources (rows, columns, cards) keep their default. Only look inside the UI: the editor root
  // is contenteditable and the node view wrapper is draggable.
  const keep = target.closest('input, textarea, select, label, [contenteditable="true"], [draggable="true"]')
  if (keep && ui.contains(keep)) return
  e.preventDefault()
  const focusable = target.closest<HTMLElement>('button, a[href], [tabindex]')
  focusable?.focus({ preventScroll: true })
}

function openLink(e: MouseEvent | KeyboardEvent) {
  if (databaseId.value && state.value !== 'missing') options.value.open?.(databaseId.value, e)
}
</script>

<template>
  <NodeViewWrapper
    class="me-db-node"
    :class="{ 'is-selected': selected, 'is-link': !inline }"
    data-type="database-view"
    :data-database-id="databaseId ?? undefined"
    :style="reservedStyle"
  >
    <div ref="ui" class="me-db-ui" contenteditable="false" @mousedown="onMouseDown">
    <ViewSkeleton v-if="state === 'loading' && inline" :type="lastLayout" :text="m.loading" />
    <div v-else-if="state === 'loading'" class="me-db-empty" aria-busy="true">{{ m.loading }}</div>
    <div v-else-if="state === 'missing' || !source" class="me-db-empty is-missing">{{ m.notFound }}</div>
    <a
      v-else-if="!inline"
      class="me-db-link-row"
      role="link"
      tabindex="0"
      :aria-label="m.openDatabase.replace('{title}', linkTitle)"
      @click.prevent="openLink"
      @keydown.enter.prevent="openLink"
    >
      <span class="me-db-link-icon" aria-hidden="true">
        <span v-if="source.meta.value?.icon">{{ source.meta.value.icon }}</span>
        <Database v-else />
      </span>
      <span class="me-db-link-title">{{ linkTitle }}</span>
    </a>
    <DatabaseView
      v-else
      :source="source"
      :database-id="databaseId!"
      :view-id="(node.attrs.viewId as string | null)"
      :views="blockViews"
      :locale="locale"
      :options="options"
      :editable="editable"
      :scope="scope"
      @update:view-id="setView"
      @update:views="setViews"
    />
    </div>
  </NodeViewWrapper>
</template>
