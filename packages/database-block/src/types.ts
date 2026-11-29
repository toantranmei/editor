/**
 * Data shapes of the notes database contract (24-notes-contracts.md, section 1.2 / 1.3 / 1.7).
 * The block is UI only: every read and write goes through the app's `DatabaseSource`.
 */
import type { LocaleName, PaletteName } from '@toantranmei/editor'
import type { Ref } from 'vue'
import type { DatabaseMessages } from './messages'

// ── 1.2 Property ──────────────────────────────────────────────────────────────

export type PropType =
  | 'title' | 'text' | 'number' | 'select' | 'multi_select' | 'status' | 'date' | 'person' | 'files' | 'checkbox'
  | 'url' | 'email' | 'phone' | 'relation' | 'rollup' | 'formula'
  | 'created_time' | 'last_edited_time' | 'created_by' | 'last_edited_by' | 'unique_id' | 'button'

/** Option color: an editor palette name (`default` = no color). */
export type OptionColor = PaletteName | 'default'
export interface SelectOption { id: string, name: string, color: OptionColor }
export interface StatusGroup { id: string, name: string, option_ids: string[] }

export type NumberFormat = 'number' | 'percent' | 'currency'
export type RollupFn =
  | 'count' | 'count_values' | 'sum' | 'avg' | 'min' | 'max' | 'median' | 'percent_checked' | 'show_original'
  | 'earliest' | 'latest' | 'range'

export interface PropConfig {
  /** number: NumberFormat; date: DateDisplay (the contract uses `format` for both). */
  format?: NumberFormat | DateDisplay
  currency?: string
  decimals?: number
  /** select / multi_select / status */
  options?: SelectOption[]
  /** status */
  groups?: StatusGroup[]
  /** date */
  time?: boolean
  /** relation */
  database_id?: string
  two_way_prop_id?: string
  /** relation: at most this many pages (1 = "1 page"). */
  limit?: number
  /** rollup */
  relation_prop_id?: string
  target_prop_id?: string
  fn?: RollupFn
  /** formula */
  expression?: string
  /** title: row templates of the database (sources without `rowTemplates`). */
  templates?: RowTemplate[]
  /** title: the database's automations (trigger → actions), run by the client that made the triggering write. */
  automations?: Automation[]
  /** button: text on the button (default: the property name). */
  label?: string
  /** button: what a click does, in order. */
  actions?: DbAction[]
  /** Any property: a description shown when hovering its header (Notion's ⓘ). */
  description?: string
  /** unique_id */
  prefix?: string
  /** select / multi_select: keep options sorted (new ones land in order). */
  option_sort?: 'asc' | 'desc'
  /** status / select: option new rows start with. */
  default_option_id?: string
  /** number / numeric rollup: draw the value as a bar or a ring (`divide_by` = full, default 100). */
  show_as?: 'number' | 'bar' | 'ring'
  show_color?: OptionColor
  divide_by?: number
  /** bar / ring: also print the number (default true). */
  show_number?: boolean
  /** date / created_time / last_edited_time: 12-hour clock. */
  hour12?: boolean
  /** url: show the whole URL; off: the host only. */
  full_url?: boolean
  [key: string]: unknown
}

export type DateDisplay = 'full' | 'short' | 'dmy' | 'mdy' | 'ymd' | 'relative'

export interface Prop {
  id: string
  name: string
  type: PropType
  config?: PropConfig
  position: string
}

/** Cell values (JSON) per type. */
/**
 * `remind`: a reminder (`DateRemind`) and `remind_at`, when it is due (RFC 3339, computed in the editor's time zone;
 * the host notifies whoever set it).
 */
export interface DateValue { start: string, end?: string, remind?: DateRemind, remind_at?: string }
/** Before the date: on the day / at the time, minutes, hours, days or a week before (9:00 for dates without time). */
export type DateRemind = 'at_time' | '5m' | '10m' | '15m' | '30m' | '1h' | '2h' | '1d' | '2d' | '1w'
export interface FileValue { id: string, name: string, url: string }

// ── 1.3 View ──────────────────────────────────────────────────────────────────

export type ViewType = 'table' | 'board' | 'calendar' | 'timeline' | 'gallery' | 'list' | 'chart' | 'pivot' | 'form' | 'feed' | 'dashboard'

export type TextOp = 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'starts_with' | 'ends_with' | 'is_empty' | 'is_not_empty'
export type NumberOp = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'is_empty' | 'is_not_empty'
export type SelectOp = 'is' | 'is_not' | 'is_any_of' | 'is_none_of'
export type ListOp = 'contains' | 'not_contains' | 'contains_any' | 'contains_all'
export type DateOp = 'is' | 'before' | 'after' | 'on_or_before' | 'on_or_after' | 'between' | 'is_relative'
export type FilterOp = TextOp | NumberOp | SelectOp | ListOp | DateOp

export type RelativeDate =
  | 'today' | 'tomorrow' | 'yesterday' | 'this_week' | 'past_week' | 'next_week' | 'this_month' | 'past_month'
  | 'next_month' | 'past_year' | 'next_year'

export interface FilterCondition { prop: string, op: FilterOp, value?: unknown }
export type FilterGroup = { and: FilterNode[] } | { or: FilterNode[] }
export type FilterNode = FilterCondition | FilterGroup

/**
 * A row template (New ▾): property values a new row starts with; `default` is used by "New". `repeat`: the host makes
 * a row from it every day / week / month from `start` (RFC 3339), as `by` (Notion's "Duplicate every…").
 *
 * Where it lives: with a source that has `rowTemplates`, each template is its own record (`upsertRowTemplate` /
 * `deleteRowTemplate`, ordered by `position`) and its page content is the page with the template's id
 * (`source.copyRowBody(template.id, row)`). Otherwise the list is kept in the title property's `config.templates` and
 * `body_from` names the row whose page content new rows get.
 */
export interface RowTemplate {
  id: string
  name: string
  values: Record<string, unknown>
  default?: boolean
  /** Sources with `rowTemplates`: place in the list (fractional key, as rows). */
  position?: string
  body_from?: string
  repeat?: { every: TemplateRepeat, start: string, by?: string }
}
export type TemplateRepeat = 'day' | 'week' | 'month'

// ── Buttons and automations ───────────────────────────────────────────────────

/**
 * A value an action writes into a property: `value` is a contract cell value (as `setCell` takes it; `null` clears),
 * or `dynamic` is resolved when the action runs: `today` / `now` (date: `{ start: 'YYYY-MM-DD' }` / RFC 3339),
 * `me` (person: `[current user id]`, from `source.currentUserId`).
 */
export interface ActionValue { prop: string, value?: unknown, dynamic?: 'today' | 'now' | 'me' }

/**
 * One step of a button or an automation (Notion's actions), in the schema the `button` block and the server share
 * (`ButtonAction`). `set_props`: edit properties of the row; `add_row`: create a row in this database
 * (`database_id`; `open`: open it, buttons only); `open_url`: open `url` (http, https, mailto, tel) or the row's
 * URL property `prop` (buttons only); `show_confirm`: ask before running the next steps (buttons only).
 * Steps saved as `set_values`, or an `add_row` without `database_id`, are read as these ([`normalizeActions`]).
 */
export type DbAction =
  | { id: string, type: 'set_props', values: ActionValue[] }
  | { id: string, type: 'add_row', database_id: string, values: ActionValue[], open?: boolean }
  | { id: string, type: 'open_url', url?: string, prop?: string }
  | { id: string, type: 'show_confirm', message?: string }
export type DbActionType = DbAction['type']

/** Config of a `button` property. */
export interface ButtonConfig { label?: string, actions: DbAction[] }

/**
 * What starts an automation: a new row, or a property change (`prop` absent = any property; `condition`: only
 * when the new value matches, a filter condition on `prop`).
 */
export type AutomationTrigger =
  | { type: 'row_added' }
  | { type: 'prop_changed', prop?: string, condition?: FilterCondition }

/** A database automation (title property's `config.automations`). */
export interface Automation { id: string, name?: string, enabled: boolean, trigger: AutomationTrigger, actions: DbAction[] }

/** A conditional color rule (`config.colors`): rows (or one cell) matching `condition` get `color`. */
export interface ColorRule { id: string, condition: FilterCondition, color: OptionColor, scope?: 'row' | 'prop' }

export interface Sort { prop: string, dir: 'asc' | 'desc' }
export interface GroupBy {
  prop: string
  hide_empty?: boolean
  /** Manual group order (keys; '' = no value). */
  order?: string[]
  /** Sort groups by label instead of the manual / option order. */
  sort?: 'asc' | 'desc'
  /** Group keys not shown ('' = no value). */
  hidden?: string[]
}

export type AggregateFn =
  | 'count' | 'count_values' | 'count_empty' | 'count_not_empty' | 'percent_empty' | 'percent_not_empty' | 'unique'
  | 'sum' | 'avg' | 'min' | 'max' | 'median' | 'range' | 'earliest' | 'latest' | 'checked' | 'unchecked'
  | 'percent_checked'

/** How a row opens (per view, `config.open_in`): a panel on the right, a centered dialog, or the whole page. */
export type OpenMode = 'side_peek' | 'center_peek' | 'full_page'

export type ChartKind = 'bar' | 'line' | 'area' | 'pie' | 'donut' | 'scatter'
export type ValueFn = 'count' | 'sum' | 'avg' | 'min' | 'max'

/** The chart part of a chart view's config (also a dashboard chart widget's). */
export interface ChartSpec {
  chart?: ChartKind
  x?: { prop: string, bucket?: 'day' | 'week' | 'month' | 'year' }
  y?: Array<{ prop?: string, fn: ValueFn }>
  series?: string
  stacked?: boolean
}

/**
 * A dashboard widget (`config.widgets`, in grid order): a chart (the `ChartSpec` fields) or a number card (`fn` of
 * `prop` over the rows, Notion's calculations; `count` needs no prop). `filter` narrows the rows of this widget (on
 * top of the view's filter). `span`: 1 = half the width, 2 = the whole width (default 1).
 */
export interface DashboardWidget extends ChartSpec {
  id: string
  kind: 'chart' | 'number'
  title?: string
  span?: 1 | 2
  /** number: property and calculation (an `AggregateFn`, default `count`). */
  prop?: string
  fn?: AggregateFn
  filter?: FilterGroup
}

/**
 * Optional second argument of `chart`: a dashboard widget's chart (`widget` = its id in the view's
 * `config.widgets`). Its fields replace the view's chart config; `filter`, when present, replaces the view's filter
 * (`null` = none) like `RowQuery.filter`.
 */
export interface ChartQuery extends ChartSpec {
  widget?: string
  filter?: FilterGroup | null
  search?: string
}

export interface ViewConfig {
  filter?: FilterGroup
  sorts?: Sort[]
  group_by?: GroupBy
  /** Visible property ids, in column order. Missing: every property, by position. */
  visible?: string[]
  widths?: Record<string, number>
  /** Wrap every column's text (table); `wraps` per column overrides it. */
  wrap?: boolean
  /** Per-column text wrapping (table): property id → wrap. */
  wraps?: Record<string, boolean>
  /** Table: number of leading columns kept in view while scrolling sideways. Default 1 (the title). */
  freeze?: number
  /** Conditional colors, first match wins (row / card, or per cell with scope `prop`). */
  colors?: ColorRule[]
  /** Table / list / board: sub-items — a relation to this database holding each row's parent. */
  sub_items?: string
  /**
   * How sub-items show (Notion's "Show sub-items as"): `nested` (default; parents listed, sub-items under their
   * parent: ▸ in table / list, "N sub-items" on board cards) or `flat` (every row, sub-items name their parent).
   */
  sub_items_display?: 'nested' | 'flat'
  /** Form: description under the title, required questions (property ids). */
  form_description?: string
  form_required?: string[]
  /** Share form is on (the host's public link answers it): mirrors the last `source.formLink` call. */
  form_shared?: boolean
  /** Table: draw the lines between columns (default true). */
  vertical_lines?: boolean
  /** Inline table / list: lines, inline gallery: cards shown before "Load more" (default 50; 0 = no limit, a scroll box). Feed: posts per page (default 10). */
  load_limit?: number
  /** Feed: show each row's page content preview (`source.rowPreview`, default true). */
  feed_preview?: boolean
  /** How rows open from this view. Default `side_peek`. */
  open_in?: OpenMode
  aggregates?: Record<string, AggregateFn | string>
  /**
   * board / gallery / list / calendar / timeline / feed: card preview (board; `CardPreview`), shown properties, card size
   * (board), card layout (board / gallery: properties one per line, `list`, the default, or wrapped, `compact`).
   */
  card?: { cover?: CardPreview, props?: string[], size?: 's' | 'm' | 'l', layout?: 'list' | 'compact' }
  /** board: tint columns with their option color. */
  color_columns?: boolean
  /** gallery / board: fit the cover image instead of cropping it. */
  fit_image?: boolean
  /** calendar: show Saturday and Sunday (default true). */
  show_weekends?: boolean
  /** timeline: show the title column next to the bars (default true). */
  show_table?: boolean
  /** calendar */
  date_prop?: string
  /** calendar: wrap event titles instead of cutting them. */
  wrap_titles?: boolean
  /** table / board / gallery / list: show the row pages' icons (`Row.icon`) before their titles (default true). */
  show_page_icon?: boolean
  /** The view tab's icon (an emoji or an image URL); missing: the layout's icon. */
  icon?: string
  /** The view tab shows its icon and name (`name`, default) or only the icon (`icon`; the name is the tooltip). */
  tab_display?: 'name' | 'icon'
  /** Show the database title above this view (default true; Notion's "Show data source title"). */
  show_title?: boolean
  /**
   * A view of a linked database block (Notion's linked database): shown only by the blocks that list it (the
   * `databaseView` node's `views`), not among the database's own views.
   */
  linked?: boolean
  /** calendar: "Show calendar as" one week instead of the month grid. */
  calendar_as?: 'week'
  /** timeline */
  start_prop?: string
  end_prop?: string
  scale?: 'day' | 'week' | 'month' | 'quarter' | 'year'
  /** gallery card preview (board: `card.cover`). */
  cover?: CardPreview
  size?: 's' | 'm' | 'l'
  /** chart */
  chart?: ChartKind
  x?: { prop: string, bucket?: 'day' | 'week' | 'month' | 'year' }
  y?: Array<{ prop?: string, fn: ValueFn }>
  series?: string
  stacked?: boolean
  /** dashboard: the widgets, in grid order. */
  widgets?: DashboardWidget[]
  /** pivot */
  rows?: string[]
  cols?: string[]
  values?: Array<{ prop?: string, fn: string }>
  totals?: boolean
  [key: string]: unknown
}

/**
 * Card preview of board / gallery cards (Notion's Layout → Card preview): a `files` property id (its first image),
 * the row page's cover (`page_cover`) or the start of its content (`page_content`), both read with
 * `source.rowPreview`. Missing / empty: none.
 */
export type CardPreview = 'page_cover' | 'page_content' | (string & {})

export interface View {
  id: string
  name: string
  type: ViewType
  position: string
  config: ViewConfig
}

// ── 1.7 Source ────────────────────────────────────────────────────────────────

/** A formula's styled text: `b` bold, `i` italic, `u` underline, `s` strikethrough, `c` code, palette colors. */
export interface StyledText {
  text: string | null
  b?: boolean
  i?: boolean
  u?: boolean
  s?: boolean
  c?: boolean
  /** Palette name of the text color / background (`red`, `blue` …). */
  color?: string
  background?: string
  /** Opened only when it is an `http(s):` or `mailto:` URL. */
  link?: string | null
}

export interface Row {
  id: string
  position: string
  values: Record<string, unknown>
  /** formula / rollup / created_* / unique_id results. */
  computed?: Record<string, unknown>
  /**
   * Formulas whose value is styled text (Notion's `style()`, `link()`), by prop id: the text and its styles, drawn in
   * the cell (`computed` keeps the plain text, which sorts, filters and copies use).
   */
  styled?: Record<string, StyledText>
  /**
   * The row page's icon (an emoji, or an image URL), shown before the title when the view's `show_page_icon` is on.
   * Row data: the views read no other icon (a source keeps it with the row and returns it with the rows).
   */
  icon?: string | null
  /**
   * Titles of the rows its relation cells name (any database), by row id, as the source knows them. A relation cell
   * shows these titles; a row the source does not know (deleted, or in a database this viewer cannot read) is left out,
   * as Notion shows a page you have no access to: never its id.
   */
  titles?: Record<string, string>
}

/** What `source.rowPreview` tells about a row page (card previews). Every field is optional. */
export interface RowPreview {
  /** @deprecated Not read since 0.7: a row's icon is `Row.icon`, returned with the rows. */
  icon?: string | null
  /** URL of the page's cover image (Card preview → Page cover). */
  cover?: string | null
  /** First image of the page content (Card preview → Page content; wins over `text`). */
  image?: string | null
  /** Start of the page content as plain text (Card preview → Page content). */
  text?: string | null
}

export interface RowWindow { offset: number, limit: number }
export interface RowPage { rows: Row[], total: number }
/**
 * A group of a grouped view: `count` rows of the view (filtered); `total` rows of the whole database (the view's
 * filters and search left out), when the source knows it. A group with `count` 0 is a column the filter emptied;
 * "Hide empty groups" hides the ones with no row in the database (`total` 0; `count` 0 without a `total`).
 */
export interface Group { key: string | null, label: string, count: number, total?: number }
export interface ChartResult { x: Array<string | number>, series: Array<{ name: string, data: number[] }> }
export interface PivotResult {
  rows: string[][]
  cols: string[][]
  cells: (number | null)[][]
  totals?: { rows?: (number | null)[], cols?: (number | null)[], grand?: number | null }
}
export interface Person { id: string, name: string, avatar?: string }

/**
 * Transient query options this block adds (not part of a view's saved config): the toolbar search box.
 * Optional third argument of `rows` / `groups` / `rowsInGroup` / `aggregate`; sources may ignore it.
 */
export interface RowQuery {
  search?: string
  /**
   * The viewer's unsaved filter / sorts (Notion's "Reset / Save for everyone"): when present they replace the
   * view's saved `filter` / `sorts` for this query (`null` filter = no filter). Sources that ignore them show
   * the saved ones until the viewer saves.
   */
  filter?: FilterGroup | null
  sorts?: Sort[]
}

/** Result of the optional `validateFormula`: an error has its message and the part of the expression it is about
 * (`position` … `end`, UTF-16 offsets; the editor highlights it). `propId`: the error is in another formula this
 * one reads (its offsets are in that formula; the editor names it instead of marking this expression). */
export type FormulaCheck = { ok: true, type?: 'number' | 'string' | 'boolean' | 'date' } | { ok: false, error: string, position?: number, end?: number, code?: string, propId?: string }

/**
 * Why a formula property computes nothing (its expression does not compile: unknown function or property, type
 * error…): shown in its cells instead of a value. `start` … `end` is the part of the expression it is about; `propId`
 * names another formula when the error is in one it reads.
 */
export interface FormulaCellError { message: string, start?: number, end?: number, code?: string, propId?: string }

export interface DatabaseSource {
  /**
   * `locked`: Lock database — properties, views and layout can't change (data still can). `icon_image`: an image icon
   * (a URL, e.g. Notion's uploaded icons), shown instead of the emoji `icon`.
   */
  meta: Ref<{ title: string, icon?: string | null, icon_image?: string | null, locked?: boolean } | undefined>
  props: Ref<Prop[]>
  views: Ref<View[]>
  version: Ref<number>
  canEditContent: Ref<boolean>
  canEditStructure: Ref<boolean>

  rows: (viewId: string, window: RowWindow, query?: RowQuery) => Promise<RowPage>
  groups: (viewId: string, query?: RowQuery) => Promise<Group[]>
  rowsInGroup: (viewId: string, key: string | null, window: RowWindow, query?: RowQuery) => Promise<RowPage>
  aggregate: (viewId: string, propId: string, fn: string, query?: RowQuery) => Promise<number | string | null>
  /** `query` (dashboard widgets): another chart config / filter than the view's own; older sources ignore it. */
  chart: (viewId: string, query?: ChartQuery) => Promise<ChartResult>
  pivot: (viewId: string) => Promise<PivotResult>
  sql?: (query: string) => Promise<{ columns: string[], rows: unknown[][] } | { error: string }>

  setCell: (rowId: string, propId: string, value: unknown) => void
  /** `icon`: the new row page's icon (row data; a duplicate keeps the row's). Older sources ignore it. */
  createRow: (init?: { values?: Record<string, unknown>, after?: string | null, icon?: string | null }) => string
  deleteRows: (ids: string[]) => void
  moveRow: (rowId: string, after: string | null, before: string | null) => void
  upsertProp: (prop: Prop) => void
  deleteProp: (id: string) => void
  upsertView: (view: View) => void
  deleteView: (id: string) => void
  /** Picking an emoji (`icon`) replaces an image icon too: the source clears its `icon_image`. */
  setMeta: (meta: { title?: string, icon?: string | null, locked?: boolean }) => void
  /**
   * Opens a row. `mode` is the view's "Open pages in" setting (`config.open_in`, default `side_peek`), passed since
   * 0.2; older sources simply ignore it. `DatabaseBlockOptions.openRow` (when set) is called instead.
   */
  openRow: (rowId: string, mode?: OpenMode) => void
  searchRows: (databaseId: string, query: string) => Promise<Array<{ id: string, title: string }>>
  people: (query: string) => Promise<Person[]>
  upload?: (file: File) => Promise<FileValue>

  // ── Additions of this block (optional) ──
  /** Id of the signed-in person (buttons / automations "Me"); without it "Me" is not offered. */
  currentUserId?: () => string | null | undefined
  /** Brings deleted rows back (same ids, values and body); undo uses it when present. */
  restoreRows?: (ids: string[]) => void
  /** Databases a relation can point to (Relation → "Related to" picker); without it the id is typed. */
  searchDatabases?: (query: string) => Promise<Array<{ id: string, title: string, icon?: string | null, path?: string }>>
  /** Properties of another database (rollup target, two-way names); without it the target id is typed. */
  propsOf?: (databaseId: string) => Promise<Prop[]>
  /** Share form: turns the public link of a form view on or off; resolves to its URL (absent: no sharing). */
  formLink?: (viewId: string, enabled: boolean) => Promise<{ url: string, enabled: boolean }>
  /**
   * Template page content: copy the page of `from` into the new (empty) `to`. With `rowTemplates`, either may be a
   * template id (a row made from a template; "Save as template" copies a row's page into the new template).
   */
  copyRowBody?: (from: string, to: string) => Promise<void>
  /**
   * The database's row templates as separate records (last-write-wins each, synced like rows): when present the block
   * reads and writes templates here instead of the title property's `config.templates`.
   */
  rowTemplates?: Ref<RowTemplate[]>
  /** Creates or replaces one row template (with `rowTemplates`). */
  upsertRowTemplate?: (template: RowTemplate) => void
  /** Deletes one row template (with `rowTemplates`); rows made from it keep what they got. */
  deleteRowTemplate?: (id: string) => void
  /**
   * Checks a formula while it is typed in the property editor. `prop`: the property being edited (its id when it
   * exists, and its config as edited so far, e.g. a host flag that changes how the formula computes).
   */
  validateFormula?: (expression: string, prop?: { id?: string, config?: Prop['config'] }) => Promise<FormulaCheck> | FormulaCheck
  /** Formula properties that do not compile, by prop id: their cells show the error (and where it is) instead of a value. */
  formulaErrors?: Ref<Record<string, FormulaCellError>>
  /**
   * Rows of the view whose `propId` date range overlaps `[start, end]` (ISO dates, inclusive), for calendar and
   * timeline. Without it those views read the first `rangeLimit` rows of the view and filter them here.
   */
  rowsInRange?: (viewId: string, propId: string, start: string, end: string, query?: RowQuery) => Promise<Row[]>
  /**
   * Page cover / content previews of rows (feed posts, board and gallery "Card preview: Page cover / Page content"),
   * asked in batches for the rows on screen. Rows missing from the result have no preview. Without it those previews
   * stay empty.
   */
  rowPreview?: (rowIds: string[]) => Promise<Record<string, RowPreview>>
}

// ── Block options ─────────────────────────────────────────────────────────────

/** A viewer's unsaved filter / sorts of a view (`filter: null` = the saved filter turned off). */
export interface ViewDraft { filter?: FilterGroup | null, sorts?: Sort[] }

/**
 * Where viewers' drafts live between sessions (`DatabaseBlockOptions.draftStore`). `get` is read when a view opens,
 * `set` on every change (`null` after Save / Reset). `databaseId` is passed too, for stores shared by databases.
 */
export interface DraftStore {
  get: (viewId: string, databaseId?: string) => ViewDraft | null
  set: (viewId: string, draft: ViewDraft | null, databaseId?: string) => void
}

export type DatabaseKind = 'inline' | 'full_page'

export interface DatabaseBlockOptions {
  /** The app's data adapter for a database (may resolve asynchronously; cached per id by the block). */
  source: ((databaseId: string) => DatabaseSource | Promise<DatabaseSource>) | null
  /** Creates a database (server creates its `title` property and a table view) and resolves to its id. */
  createDatabase: ((kind: DatabaseKind) => Promise<string>) | null
  /** Opens a database as a page ("Database – full page" links, "Open as full page"). */
  open?: ((databaseId: string, event?: MouseEvent | KeyboardEvent) => void) | null
  /**
   * Opens a row in the given mode (the host renders the side / center peek or navigates). When set, the block calls
   * it instead of `source.openRow`. `event`: the click, e.g. to open a new tab on Cmd / Ctrl-click.
   */
  openRow?: ((databaseId: string, rowId: string, mode: OpenMode, event?: MouseEvent | KeyboardEvent) => void) | null
  /** Link to a view of the database ("Copy link to view" in the tab menu). */
  viewUrl?: ((databaseId: string, viewId: string) => string) | null
  /** Link to a row (Copy link in the row menu). Without it the menu has no Copy link. */
  rowUrl?: ((databaseId: string, rowId: string) => string) | null
  /**
   * Keeps each viewer's unsaved filter / sorts across sessions. Default: `localStorage`, per `userId`, database and
   * view (`localDraftStore`). `false`: drafts last for the session only.
   */
  draftStore?: DraftStore | false | null
  /** The signed-in user, to keep drafts of different users on one browser apart. */
  userId?: string | null
  /** Called when `createDatabase` or a source call fails. Default: `console.error`. */
  onError?: ((error: unknown) => void) | null
  /** Override any string, per locale. */
  messages?: Partial<Record<LocaleName, Partial<DatabaseMessages>>> | null
  /**
   * Tables reach out to the edges of the page's scroll area, like Notion: their sideways scrollbar spans the page
   * while the columns stay in line with the text. The area is the nearest ancestor that scrolls or that carries
   * `data-me-bleed-root` (for a page that scrolls the document, mark its main column). Default true; `false` keeps a
   * table within its block.
   */
  bleed?: boolean
  /** Rows per window request (aligned chunks). Default 50. */
  pageSize?: number
  /** Rows read by calendar / timeline when the source has no `rowsInRange`. Default 2000. */
  rangeLimit?: number
}
