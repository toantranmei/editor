import { computed, type ComputedRef, inject, type InjectionKey, reactive, type Ref, ref, shallowReactive, watch } from 'vue'
import type { DatabaseMessages } from './messages'
import type { Automation, DatabaseBlockOptions, DatabaseSource, FilterGroup, OpenMode, Prop, Row, RowPreview, RowQuery, RowTemplate, Sort, View, ViewConfig, ViewDraft } from './types'
import { type ActionEnv, runActions, runActionsNow, stepsForSave, triggered, type TriggerEvent } from './actions'
import { colorsOf, type RowColors } from './colors'
import { rowPreviewReader } from './row-icons'
import { localDraftStore } from './drafts'
import { withHistory } from './history'
import { normalizeFilter } from './filters'
import type { ValueContext } from './values'
import { blockViews, byPosition, plainArgs, positionAfter, READ_ONLY_TYPES, uuidv7, visibleProps } from './util'

/** Everything the views of one database share (provided by `DatabaseView`). */
export interface DbContext {
  source: DatabaseSource
  databaseId: string
  options: Partial<DatabaseBlockOptions>
  view: ComputedRef<View | undefined>
  /** The views this block shows as tabs, by position ([`blockViews`]: its own list, else the database's own). */
  views: ComputedRef<View[]>
  /**
   * A view was made from this block's tabs (add, duplicate): a linked block (one listing its views) lists it too and
   * the view is marked `linked`. Returns the view to save.
   */
  ownView: (view: View) => View
  /** All properties, by position. */
  props: ComputedRef<Prop[]>
  /** Visible properties of the current view, in column order (title first). */
  visible: ComputedRef<Prop[]>
  m: ComputedRef<DatabaseMessages>
  locale: ComputedRef<string>
  canEditContent: ComputedRef<boolean>
  canEditStructure: ComputedRef<boolean>
  /** Lock database is on (`meta.locked`): structure edits are off even for editors. */
  locked: ComputedRef<boolean>
  /** Whoever may change the structure may lock / unlock. */
  canLock: ComputedRef<boolean>
  search: Ref<string>
  query: ComputedRef<RowQuery>
  /** Attributes for popovers teleported to <body> (theme scope). */
  scope: ComputedRef<Record<string, unknown>>
  valueCtx: ComputedRef<ValueContext>
  /** Names of people / titles of related rows seen so far. */
  names: { people: Map<string, string>, avatars: Map<string, string>, rows: Map<string, string> }
  /** Adds people / rows (from `people()` / `searchRows()` results) to the name caches. */
  remember: (people: Array<{ id: string, name: string, avatar?: string }>, rows?: Array<{ id: string, title: string }>) => void
  /** Cross-component UI requests (e.g. a header menu asking the toolbar to open the filter builder). */
  /** Bumped to open a toolbar panel from elsewhere (a header menu's Filter / Sort, the title menu's Edit layout).
   * `filterBar`: the chip bar of the view's filters and sorts is shown (Notion hides it until asked). */
  ui: { openFilter: number, openSort: number, openSettings: number, filterBar: boolean }
  /** "Open pages in" of the current view (default `side_peek`). */
  openMode: ComputedRef<OpenMode>
  /**
   * Opens a row with the view's mode (or `mode`): `options.openRow(databaseId, rowId, mode, event)` when set, else
   * `source.openRow(rowId, mode)`. Cmd / Ctrl-click asks for `full_page`.
   */
  openRow: (rowId: string, event?: MouseEvent | KeyboardEvent | null, mode?: OpenMode) => void
  updateView: (patch: Partial<ViewConfig> | ((config: ViewConfig) => ViewConfig)) => void
  /**
   * `source.createRow` plus the properties' defaults (`config.default_option_id`) and the default template's
   * values (`template`: a template id, or `false` for none — pasted rows) for values not given.
   */
  createRow: (init?: { values?: Record<string, unknown>, after?: string | null, icon?: string | null }, opts?: { template?: string | false }) => string
  /** Row templates: `source.rowTemplates` (by position) when the source has them, else the title's `config.templates`. */
  templates: ComputedRef<RowTemplate[]>
  /** Saves the whole list: with `rowTemplates`, one upsert per new or changed template and a delete per removed one. */
  saveTemplates: (list: RowTemplate[]) => void
  /**
   * "Save as template": a new template with `values` named `name`, whose page content is `rowId`'s. Returns its id
   * (undefined when the caller may not change templates).
   */
  saveRowAsTemplate: (rowId: string, name: string, values: Record<string, unknown>) => string | undefined
  /** Database automations (title property's `config.automations`), run after this client's own writes. */
  automations: ComputedRef<Automation[]>
  saveAutomations: (list: Automation[]) => void
  /**
   * Runs a button property's actions on `row` as one undo step. `confirm` shows the "Show confirmation" steps
   * (without it they pass). Does nothing without edit content rights.
   */
  runButton: (prop: Prop, row: Row | null, ui?: { confirm?: (message: string) => Promise<boolean> | boolean }) => Promise<void>
  /**
   * The viewer's unsaved filter / sorts of the current view (Notion's "Reset / Save for everyone"). `view` already
   * shows them; `saveDraft` writes them into the view, `resetDraft` drops them.
   */
  draft: ComputedRef<{ filter?: FilterGroup | null, sorts?: Sort[] } | null>
  saveDraft: () => void
  resetDraft: () => void
  /** Conditional colors of a row in the current view (`config.colors`). */
  colors: (row: Row) => RowColors
  /**
   * The icon before a row's title in the current view (`show_page_icon`): the row's `icon`, else its page's from
   * `source.rowPreview` (batched for the rows rendered); null for none.
   */
  rowIcon: (row: Row | undefined) => string | null
  /** A row page's preview from `source.rowPreview` (batched, shared by the views); undefined until it arrives. */
  rowPreview: (rowId: string) => RowPreview | undefined
  /** Undo / redo of the data writes made through this block. */
  undo: () => void
  redo: () => void
  canUndo: Ref<boolean>
  canRedo: Ref<boolean>
  report: (error: unknown) => void
}

/** Views that show sub-items. */
export const SUB_ITEM_VIEWS = ['table', 'list', 'board']

/** Sub-items setting of a view: the parent relation and whether sub-items nest; undefined when off. */
export function subItemsOf(view: View | undefined, props: Prop[]): { prop: Prop, nested: boolean } | undefined {
  const id = view && SUB_ITEM_VIEWS.includes(view.type) ? view.config.sub_items : undefined
  const prop = id ? props.find(p => p.id === id && p.type === 'relation') : undefined
  return prop ? { prop, nested: view!.config.sub_items_display !== 'flat' } : undefined
}

export const DB_KEY: InjectionKey<DbContext> = Symbol('mei-database')

export function useDb(): DbContext {
  const ctx = inject(DB_KEY)
  if (!ctx) throw new Error('[database-block] used outside <DatabaseView>')
  return ctx
}

export function createContext(input: {
  source: DatabaseSource
  databaseId: string
  options: Partial<DatabaseBlockOptions>
  viewId: () => string | null | undefined
  /** The views a linked block lists (`databaseView` `views`), else null. */
  views?: () => readonly string[] | null | undefined
  /** A linked block's list of views changed (a view was added to it). */
  onViews?: (ids: string[]) => void
  m: () => DatabaseMessages
  locale: () => string
  editable: () => boolean
  scope: () => Record<string, unknown>
  search: Ref<string>
  /** Told about every opened row (DatabaseView re-emits it as `open-row`). */
  onOpenRow?: (rowId: string, mode: OpenMode, event?: MouseEvent | KeyboardEvent) => void
}): DbContext {
  // Every write through the block can be undone (⌘Z) / redone (⌘⇧Z).
  // Every call reaches the host with plain data: a host may post it to a worker, where a Vue proxy can't be cloned.
  const history = withHistory(stepsForSave(plainArgs(input.source), input.databaseId))
  // Automations run right after the write that triggers them, in the same undo step. Their own writes go to the
  // history source directly, so they never trigger automations again; undo / redo replay bypasses both layers.
  const recorded = history.source
  const titleOf = () => recorded.props.value.find(p => p.type === 'title')
  const automationList = computed<Automation[]>(() => titleOf()?.config?.automations ?? [])
  /** Templates as records (`source.rowTemplates`) rather than in the title property's config. */
  const ownTemplates = !!input.source.rowTemplates
  const templateList = computed<RowTemplate[]>(() => ownTemplates
    ? [...input.source.rowTemplates!.value].sort((a, b) => byPosition({ position: a.position ?? '' }, { position: b.position ?? '' }))
    : titleOf()?.config?.templates ?? [])
  /** The template a new row uses: `template` by id, the default one when undefined, none when false. */
  const templateFor = (template: string | false | undefined) =>
    template === false ? undefined : templateList.value.find(t => (template ? t.id === template : t.default))
  /** Values a new row starts with: given ones, then the template's (cells of live, writable properties), then property defaults. */
  function initValues(values: Record<string, unknown> | undefined, template: string | false | undefined) {
    const all = recorded.props.value
    const tpl = templateFor(template)
    const writable = new Set(all.filter(p => !READ_ONLY_TYPES.has(p.type)).map(p => p.id))
    const kept = Object.fromEntries(Object.entries(tpl?.values ?? {}).filter(([k]) => writable.has(k)))
    const out = { ...kept, ...values }
    for (const p of all) {
      const d = p.config?.default_option_id
      if (d && (p.type === 'status' || p.type === 'select') && out[p.id] === undefined && p.config?.options?.some(o => o.id === d)) out[p.id] = d
    }
    return out
  }
  const actionEnv = (write: DatabaseSource): ActionEnv => ({
    props: recorded.props.value,
    setCell: (rowId, propId, value) => write.setCell(rowId, propId, value),
    // A step's row uses no template (Notion's "Add page" step): the step's values and the properties' defaults only,
    // never half a template (its cells without its page).
    createRow: values => write.createRow({ values: initValues(values, false) }),
    currentUserId: recorded.currentUserId?.() ?? null,
  })
  function fire(event: TriggerEvent) {
    const list = automationList.value
    if (!list.length) return
    const due = triggered(list, event, recorded.props.value)
    if (!due.length) return
    const row: Row = { id: event.rowId, position: '', values: {} }
    for (const a of due) {
      try {
        runActionsNow(a.actions, row, actionEnv(recorded))
      }
      catch (error) {
        report(error)
      }
    }
  }
  const fired: DatabaseSource = {
    ...recorded,
    setCell(rowId, propId, value) {
      recorded.setCell(rowId, propId, value)
      fire({ type: 'prop_changed', rowId, propId, value })
    },
    createRow(init) {
      const id = recorded.createRow(init)
      fire({ type: 'row_added', rowId: id })
      return id
    },
  }
  const names = { people: new Map<string, string>(), avatars: new Map<string, string>(), rows: new Map<string, string>() }
  const namesVersion = shallowReactive({ n: 0 })
  // Rows read through the block name themselves (relations to this database, sub-items' parents show titles).
  const learn = <T extends Row[]>(rows: T): T => {
    const t = input.source.props.value.find(p => p.type === 'title')?.id
    let changed = false
    const know = (id: string, title: string) => {
      if (names.rows.get(id) === title) return
      names.rows.set(id, title)
      changed = true
    }
    for (const r of rows) {
      const title = t ? r.values[t] : undefined
      if (typeof title === 'string' && title) know(r.id, title)
      // The rows its relation cells name, wherever they are (`Row.titles`).
      for (const [id, name] of Object.entries(r.titles ?? {})) know(id, name)
    }
    if (changed) namesVersion.n++
    return rows
  }
  const inner = fired
  const source: DatabaseSource = {
    ...inner,
    rows: (viewId, window, query) => inner.rows(viewId, window, query).then((page) => {
      learn(page.rows)
      return page
    }),
    rowsInGroup: (viewId, key, window, query) => inner.rowsInGroup(viewId, key, window, query).then((page) => {
      learn(page.rows)
      return page
    }),
    rowsInRange: inner.rowsInRange ? (...args) => inner.rowsInRange!(...args).then(learn) : undefined,
  }
  const views = computed(() => blockViews(source.views.value, input.views?.()))
  const saved = computed(() => views.value.find(v => v.id === input.viewId()) ?? views.value[0])
  const report = (error: unknown) => (input.options.onError ? input.options.onError(error) : console.error('[database-block]', error))
  // Unsaved filter / sorts per view id (this viewer), kept across sessions by the draft store.
  const drafts = ref<Record<string, ViewDraft>>({})
  const store = input.options.draftStore === false ? null : input.options.draftStore ?? localDraftStore(input.options.userId)
  /** Sets (or drops, `null`) a view's draft, here and in the store. */
  const setDraft = (viewId: string, d: ViewDraft | null) => {
    if (d) drafts.value = { ...drafts.value, [viewId]: d }
    else if (viewId in drafts.value) {
      const { [viewId]: _, ...rest } = drafts.value
      drafts.value = rest
    }
    try {
      store?.set(viewId, d, input.databaseId)
    }
    catch (error) {
      report(error)
    }
  }
  // A view's stored draft comes back the first time it opens in this session.
  const loaded = new Set<string>()
  const draft = computed(() => (saved.value ? drafts.value[saved.value.id] ?? null : null))
  /** The saved view with the viewer's draft on top: what every component reads. */
  const view = computed<View | undefined>(() => {
    const v = saved.value
    const d = v && drafts.value[v.id]
    if (!v || !d) return v
    const config: ViewConfig = { ...v.config }
    if ('filter' in d) {
      if (d.filter) config.filter = d.filter
      else delete config.filter
    }
    if (d.sorts) config.sorts = d.sorts
    return { ...v, config }
  })
  watch(() => saved.value?.id, (id) => {
    if (!id || loaded.has(id) || !store) return
    loaded.add(id)
    if (id in drafts.value) return
    try {
      const d = store.get(id, input.databaseId)
      if (d) drafts.value = { ...drafts.value, [id]: d }
    }
    catch (error) {
      report(error)
    }
  }, { immediate: true })
  // A draft equal to the saved config is no draft.
  watch([drafts, saved], () => {
    const v = saved.value
    const d = v && drafts.value[v.id]
    if (!v || !d) return
    const same = (!('filter' in d) || JSON.stringify(d.filter ?? undefined) === JSON.stringify(v.config.filter))
      && (!d.sorts || JSON.stringify(d.sorts) === JSON.stringify(v.config.sorts ?? []))
    if (same) setDraft(v.id, null)
  }, { deep: true })
  const props = computed(() => [...source.props.value].sort(byPosition))
  const locale = computed(() => input.locale())

  const remember: DbContext['remember'] = (people, rows = []) => {
    for (const p of people) {
      names.people.set(p.id, p.name)
      if (p.avatar) names.avatars.set(p.id, p.avatar)
    }
    for (const r of rows) names.rows.set(r.id, r.title)
    namesVersion.n++
  }
  // Prime the name caches once (person / relation cells show names, not ids).
  source.people('').then(list => remember(list)).catch(() => {})

  const openMode = computed<OpenMode>(() => view.value?.config.open_in ?? 'side_peek')

  const previews = rowPreviewReader(input.source, report)
  const ctx: DbContext = {
    source,
    databaseId: input.databaseId,
    options: input.options,
    view,
    views,
    ownView(v) {
      const listed = input.views?.()
      if (!listed?.length) return v
      input.onViews?.([...listed, v.id])
      return { ...v, config: { ...v.config, linked: true } }
    },
    props,
    visible: computed(() => visibleProps(view.value, props.value)),
    m: computed(() => input.m()),
    locale,
    canEditContent: computed(() => input.editable() && source.canEditContent.value),
    canEditStructure: computed(() => input.editable() && source.canEditStructure.value && !source.meta.value?.locked),
    locked: computed(() => !!source.meta.value?.locked),
    canLock: computed(() => input.editable() && source.canEditStructure.value),
    search: input.search,
    query: computed(() => {
      const q: RowQuery = input.search.value.trim() ? { search: input.search.value.trim() } : {}
      const d = draft.value
      if (d && 'filter' in d) q.filter = normalizeFilter(d.filter ?? undefined) ?? null
      if (d?.sorts) q.sorts = d.sorts
      // Sub-items nested (table / list / board): the view lists the parents, rows without a parent.
      const sub = subItemsOf(view.value, props.value)?.nested ? view.value!.config.sub_items : undefined
      if (sub && props.value.some(p => p.id === sub)) {
        const base = 'filter' in q ? q.filter : view.value?.config.filter
        const top = { prop: sub, op: 'is_empty' as const }
        q.filter = base ? { and: [base, top] } : { and: [top] }
      }
      return q
    }),
    scope: computed(() => input.scope()),
    valueCtx: computed(() => {
      void namesVersion.n
      return {
        locale: locale.value,
        personName: (id: string) => names.people.get(id),
        rowTitle: (id: string) => names.rows.get(id),
      }
    }),
    names,
    remember,
    ui: reactive({ openFilter: 0, openSort: 0, openSettings: 0, filterBar: false }),
    openMode,
    openRow(rowId, event, mode) {
      const wanted: OpenMode = mode ?? (event && (event.metaKey || event.ctrlKey) ? 'full_page' : openMode.value)
      const e = event ?? undefined
      input.onOpenRow?.(rowId, wanted, e)
      try {
        if (input.options.openRow) input.options.openRow(input.databaseId, rowId, wanted, e)
        else source.openRow(rowId, wanted)
      }
      catch (error) {
        report(error)
      }
    },
    draft,
    saveDraft() {
      const v = saved.value
      const d = draft.value
      if (!v || !d || !(input.editable() && source.canEditStructure.value)) return
      const config: ViewConfig = { ...v.config }
      if ('filter' in d) {
        const f = normalizeFilter(d.filter ?? undefined)
        if (f) config.filter = f
        else delete config.filter
      }
      if (d.sorts) {
        if (d.sorts.length) config.sorts = d.sorts
        else delete config.sorts
      }
      setDraft(v.id, null)
      source.upsertView({ ...v, config })
    },
    resetDraft() {
      const v = saved.value
      if (!v) return
      setDraft(v.id, null)
    },
    updateView(patch) {
      const v = view.value
      if (!v) return
      let config = typeof patch === 'function' ? patch(v.config) : { ...v.config, ...patch }
      // Filter / sort changes are the viewer's draft until "Save for everyone" (Notion), the rest saves at once.
      const base = saved.value!
      const rest = (c: ViewConfig) => { const { filter: _f, sorts: _s, ...o } = c; return JSON.stringify(o) }
      const filterChanged = JSON.stringify(config.filter ?? null) !== JSON.stringify(v.config.filter ?? null)
      const sortsChanged = JSON.stringify(config.sorts ?? []) !== JSON.stringify(v.config.sorts ?? [])
      if ((filterChanged || sortsChanged) && rest(config) === rest(v.config)) {
        const d = { ...drafts.value[base.id] }
        if (filterChanged) d.filter = config.filter ?? null
        if (sortsChanged) d.sorts = config.sorts ?? []
        setDraft(base.id, d)
        return
      }
      // Locked: only filters and sorts change (the draft above), like Notion's lock.
      if (source.meta.value?.locked) return
      // Keep the viewer's draft out of the saved view.
      const d = drafts.value[base.id]
      if (d && 'filter' in d && !filterChanged) config = { ...config, filter: base.config.filter }
      if (d?.sorts && !sortsChanged) config = { ...config, sorts: base.config.sorts }
      const filter = normalizeFilter(config.filter)
      const next = { ...config }
      if (filter) next.filter = filter
      else delete next.filter
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]
      source.upsertView({ ...base, config: next })
    },
    createRow(init = {}, opts = {}) {
      const values = initValues(init.values, opts.template)
      const id = source.createRow(Object.keys(values).length || init.values ? { ...init, values } : init)
      // The template's page content follows (host side: the new row's page is still empty).
      const tpl = templateFor(opts.template)
      const from = ownTemplates ? tpl?.id : tpl?.body_from
      if (from && from !== id && source.copyRowBody) source.copyRowBody(from, id).catch(report)
      return id
    },
    templates: templateList,
    saveTemplates(list) {
      if (ownTemplates) {
        // Templates are structure (the server asks "edit"); unlike properties they still change while locked.
        if (!(input.editable() && source.canEditStructure.value) || !source.upsertRowTemplate) return
        const before = new Map(templateList.value.map(t => [t.id, t]))
        let last = templateList.value.reduce<string | undefined>((m, t) => (t.position && (!m || t.position > m) ? t.position : m), undefined)
        // Cells of properties deleted (or computed) since are dropped: the server keeps live, writable ones only.
        const writable = new Set(recorded.props.value.filter(p => !READ_ONLY_TYPES.has(p.type)).map(p => p.id))
        for (const t of list) {
          const old = before.get(t.id)
          let next = Object.keys(t.values).every(k => writable.has(k)) ? t : { ...t, values: Object.fromEntries(Object.entries(t.values).filter(([k]) => writable.has(k))) }
          if (!next.position) {
            last = positionAfter(last)
            next = { ...next, position: old?.position ?? last }
          }
          if (!old || JSON.stringify(old) !== JSON.stringify(next)) source.upsertRowTemplate(next)
          before.delete(t.id)
        }
        for (const id of before.keys()) source.deleteRowTemplate?.(id)
        return
      }
      const title = props.value.find(p => p.type === 'title')
      // A prop upsert: refused while locked (as the server does).
      if (!title || !(input.editable() && source.canEditStructure.value) || source.meta.value?.locked) return
      const config = { ...title.config }
      if (list.length) config.templates = list
      else delete config.templates
      source.upsertProp({ ...title, config })
    },
    saveRowAsTemplate(rowId, name, values) {
      const id = uuidv7()
      if (ownTemplates) {
        if (!(input.editable() && source.canEditStructure.value) || !source.upsertRowTemplate) return undefined
        ctx.saveTemplates([...templateList.value, { id, name, values }])
        // The row's page becomes the template's page (the template's own page is still empty).
        if (source.copyRowBody) source.copyRowBody(rowId, id).catch(report)
        return id
      }
      if (!(input.editable() && source.canEditStructure.value) || source.meta.value?.locked) return undefined
      ctx.saveTemplates([...templateList.value, { id, name, values, body_from: rowId }])
      return id
    },
    automations: automationList,
    saveAutomations(list) {
      const title = props.value.find(p => p.type === 'title')
      // A prop upsert: refused while locked (as the server does).
      if (!title || !(input.editable() && source.canEditStructure.value) || source.meta.value?.locked) return
      const config = { ...title.config }
      if (list.length) config.automations = list
      else delete config.automations
      source.upsertProp({ ...title, config })
    },
    async runButton(prop, row, ui = {}) {
      const actions = prop.type === 'button' ? prop.config?.actions ?? [] : []
      if (!actions.length || !ctx.canEditContent.value) return
      await history.group(() => runActions(actions, row, {
        ...actionEnv(source),
        confirm: ui.confirm,
        openUrl: (url) => {
          if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener')
        },
        openRow: id => ctx.openRow(id),
      })).catch(report)
    },
    colors: row => colorsOf(view.value?.config.colors, props.value, row),
    rowIcon: row => previews.icon(view.value, row),
    rowPreview: id => previews.preview(id),
    undo: history.undo,
    redo: history.redo,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    report,
  }
  return ctx
}
