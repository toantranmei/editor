<script setup lang="ts">
/**
 * A whole database (title, view tabs, toolbar, current view) for a `DatabaseSource`. Used by the `databaseView`
 * node, and usable on its own, e.g. on a full-page database route: `<DatabaseView :source :database-id full />`.
 */
import { Maximize2 } from '@lucide/vue'
import { baseTokensCss, type LocaleName } from '@toantranmei/editor'
import { computed, nextTick, onBeforeUnmount, provide, ref, watch } from 'vue'
import FilterBar from './components/FilterBar.vue'
import Toolbar from './components/Toolbar.vue'
import TitleMenu from './components/TitleMenu.vue'
import ViewSkeleton from './components/ViewSkeleton.vue'
import ViewTabs from './components/ViewTabs.vue'
import { layouts } from './layout'
import { createContext, DB_KEY } from './context'
import { type DatabaseMessages, databaseMessages } from './messages'
import { takeNewDatabase } from './new-database'
import type { DatabaseBlockOptions, DatabaseSource, OpenMode } from './types'
import { isImageIcon } from './util'
import BoardView from './views/BoardView.vue'
import CalendarView from './views/CalendarView.vue'
import ChartView from './views/ChartView.vue'
import GalleryView from './views/GalleryView.vue'
import ListView from './views/ListView.vue'
import DashboardView from './views/DashboardView.vue'
import FeedView from './views/FeedView.vue'
import FormView from './views/FormView.vue'
import PivotView from './views/PivotView.vue'
import TableView from './views/TableView.vue'
import TimelineView from './views/TimelineView.vue'

const props = withDefaults(defineProps<{
  source: DatabaseSource
  databaseId: string
  /** Current view (`v-model:view-id`); the first view when missing or unknown. */
  viewId?: string | null
  /**
   * The views of a linked database block (`v-model:views`), shown as its tabs instead of the database's own views;
   * a view added from its tabs joins the list.
   */
  views?: readonly string[] | null
  locale?: LocaleName
  messages?: Partial<Record<LocaleName, Partial<DatabaseMessages>>> | null
  options?: Partial<DatabaseBlockOptions>
  editable?: boolean
  /** Full-page layout (taller scroll area, no block title by default: the host page header shows it). */
  full?: boolean
  /**
   * Show the database title above the tabs. Default: inline yes, `full` no (the page header already shows the
   * title). The title reads `source.meta.title` and writes `source.setMeta({ title })`.
   */
  showTitle?: boolean | null
  /** Theme scope for popovers teleported to <body>. Default: a plain `.me-scope`. */
  scope?: Record<string, unknown> | null
}>(), { viewId: null, views: null, locale: 'vi', messages: null, options: () => ({}), editable: true, full: false, showTitle: null, scope: null })
const emit = defineEmits<{
  'update:viewId': [viewId: string]
  'update:views': [views: string[]]
  'open': [databaseId: string, event?: MouseEvent]
  /** A row was opened (also sent to `options.openRow` / `source.openRow`). */
  'openRow': [rowId: string, mode: OpenMode, event?: MouseEvent | KeyboardEvent]
  /** The title was edited here (already written with `source.setMeta`). */
  'update:title': [title: string]
}>()

// Standalone use (outside <MeiEditor>): make sure the design tokens exist.
if (typeof document !== 'undefined' && !document.getElementById('mei-editor-tokens')) {
  const style = document.createElement('style')
  style.id = 'mei-editor-tokens'
  style.textContent = baseTokensCss()
  document.head.prepend(style)
}

const localView = ref<string | null>(props.viewId)
watch(() => props.viewId, v => (localView.value = v))
const localViews = ref<readonly string[] | null>(props.views)
watch(() => props.views, v => (localViews.value = v))
const search = ref('')
const m = computed(() => databaseMessages(props.locale, props.messages ?? props.options.messages))
const db = createContext({
  source: props.source,
  databaseId: props.databaseId,
  options: props.options,
  viewId: () => localView.value,
  views: () => localViews.value,
  onViews: (ids) => {
    localViews.value = ids
    emit('update:views', ids)
  },
  m: () => m.value,
  locale: () => props.locale,
  editable: () => props.editable,
  scope: () => props.scope ?? { class: ['me-scope'] },
  search,
  onOpenRow: (rowId, mode, event) => emit('openRow', rowId, mode, event),
})
provide(DB_KEY, db)

function select(id: string) {
  localView.value = id
  emit('update:viewId', id)
}
const type = computed(() => db.view.value?.type ?? 'table')
// The layout of this block's view, remembered for its skeleton next time (layout.ts; the node view keys it the same).
const layoutKey = computed(() => `${props.databaseId}:${props.viewId ?? ''}`)
const lastLayout = computed(() => layouts.get(layoutKey.value)?.type)
watch([() => db.view.value?.type, layoutKey], ([t, key]) => {
  if (t && !props.full) layouts.set(key, { type: t })
}, { immediate: true })
const VIEWS = { table: TableView, board: BoardView, calendar: CalendarView, timeline: TimelineView, gallery: GalleryView, list: ListView, chart: ChartView, pivot: PivotView, form: FormView, feed: FeedView, dashboard: DashboardView }
const viewRef = ref<{ newRow?: (seg?: number, top?: boolean) => void } | null>(null)

// ── Title: `source.meta.title`, saved while typing (debounced) and on blur / Enter ──
const singleView = computed(() => db.views.value.length <= 1)
/** The database's icon before its title: its image (Notion's uploaded icons) wins over its emoji. */
const metaIcon = computed(() => props.source.meta.value?.icon_image || props.source.meta.value?.icon || null)
const titleShown = computed(() => (props.showTitle ?? !props.full) && db.view.value?.config.show_title !== false)
const metaTitle = computed(() => props.source.meta.value?.title ?? '')
const title = ref(metaTitle.value)
const titleFocused = ref(false)
const titleInput = ref<HTMLInputElement | null>(null)
function editTitle() {
  titleInput.value?.focus()
  titleInput.value?.select()
}
// Just created from the slash menu: type its name right away (like Notion). The title row appears once the view has
// loaded (later on a slow / worker-backed source), so focus it when it shows up.
const focusTitle = takeNewDatabase(props.databaseId)
if (focusTitle) {
  let done = false
  const stop = watch(titleInput, (el) => {
    if (!el || done) return
    done = true
    nextTick(() => el.focus())
  }, { flush: 'post' })
  onBeforeUnmount(stop)
}
// Remote / host renames show up unless the user is typing here.
watch(metaTitle, (t) => {
  if (!titleFocused.value) title.value = t
})
let titleTimer: ReturnType<typeof setTimeout> | undefined
function saveTitle() {
  clearTimeout(titleTimer)
  if (!db.canEditStructure.value || title.value === metaTitle.value) return
  props.source.setMeta({ title: title.value })
  emit('update:title', title.value)
}
function onTitleInput() {
  clearTimeout(titleTimer)
  titleTimer = setTimeout(saveTitle, 400)
}
function onTitleBlur() {
  titleFocused.value = false
  saveTitle()
}
onBeforeUnmount(saveTitle)

function newFromTemplate(templateId: string) {
  if (!db.canEditContent.value) return
  db.openRow(db.createRow({}, { template: templateId }))
}
function newRow(where: 'top' | 'bottom' = 'bottom') {
  if (!db.canEditContent.value) return
  const view = viewRef.value
  if (type.value === 'table' && view?.newRow) return view.newRow(undefined, where === 'top')
  const id = db.createRow(where === 'top' ? { after: null } : {})
  db.openRow(id)
}

/** ⌘Z / Ctrl+Z undoes the last data change made in this block, ⌘⇧Z / Ctrl+Y redoes it (not while typing in a field). */
function onUndoKey(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return
  const k = e.key.toLowerCase()
  const redo = (k === 'z' && e.shiftKey) || k === 'y'
  if (k !== 'z' && k !== 'y') return
  // A field inside the database keeps its own undo (the editor around the block is contenteditable too: ignore it).
  const field = (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')
  if (field && (e.currentTarget as HTMLElement).contains(field)) return
  if (redo ? !db.canRedo.value : !db.canUndo.value) return
  e.preventDefault()
  e.stopPropagation()
  if (redo) db.redo()
  else db.undo()
}

defineExpose({ db, view: viewRef })
</script>

<template>
  <div class="me-db" :class="{ 'is-full': full, 'is-readonly': !db.canEditContent.value, 'has-title': titleShown }" :data-view-type="type" @keydown="onUndoKey">
    <!-- Like Notion: with one view there's no tab bar; "+" (add view) follows the title and the toolbar shares its row. -->
    <div v-if="titleShown" class="me-db-header" :class="{ 'is-single': singleView }">
      <span v-if="metaIcon" class="me-db-icon" aria-hidden="true"><img v-if="isImageIcon(metaIcon)" :src="metaIcon" alt="" class="me-db-icon-image" decoding="async"><template v-else>{{ metaIcon }}</template></span>
      <input
        ref="titleInput"
        v-model="title"
        class="me-db-title"
        :readonly="!db.canEditStructure.value"
        :placeholder="m.titlePlaceholder"
        :aria-label="m.titlePlaceholder"
        data-db-title
        @focus="titleFocused = true"
        @input="onTitleInput"
        @blur="onTitleBlur"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
        @keydown.esc="title = metaTitle; ($event.target as HTMLInputElement).blur()"
      >
      <ViewTabs v-if="singleView" compact @select="select" />
      <TitleMenu :full="full" @select="select" @edit-title="editTitle" @edit-layout="db.ui.openSettings++" />
      <span class="me-db-header-end">
        <button v-if="options.open && !full" type="button" class="me-db-icon-button me-db-header-action" :aria-label="m.openFullPage" :title="m.openFullPage" @click="emit('open', databaseId, $event); options.open?.(databaseId, $event)">
          <Maximize2 />
        </button>
        <Toolbar v-if="singleView" @new-row="newRow" @new-from-template="newFromTemplate" />
      </span>
    </div>
    <div v-if="!singleView || !titleShown" class="me-db-topbar">
      <ViewTabs @select="select" />
      <Toolbar @new-row="newRow" @new-from-template="newFromTemplate" />
    </div>
    <FilterBar />
    <component :is="VIEWS[type]" v-if="db.view.value" ref="viewRef" :key="db.view.value.id" :full="full" />
    <ViewSkeleton v-else :type="lastLayout" :text="m.loading" />
  </div>
</template>
