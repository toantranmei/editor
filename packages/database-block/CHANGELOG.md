# @toantranmei/database-block

## 0.4.0

### Minor Changes

- 75d14ae: Button properties (and automations) use the steps of the `button` block: `set_values` is now `set_props`, and an
  `add_row` carries `database_id` (the database it adds to; the block still adds to its own). `open_url` keeps its
  `prop` (the URL property to open) and a typed URL is saved with its scheme (`example.com` becomes
  `https://example.com`). Steps saved the old way are read as the new ones and rewritten the next time the property is
  saved, so a host can validate the property's config with one schema (`notes_core::schema::ButtonAction` in Notee).
  New exports: `normalizeActions`; `newAction(type, databaseId)`. "Today" a button writes stays the user's local date.
  
  Every property write of the block now carries steps in that schema (`stepsForSave`, `normalizeButtonProp`): a rename or
  copy of an older button no longer sends `set_values`, and a typed URL that can't be opened (`ftp:`, `localhost:3000`,
  `javascript:`) is saved empty with a hint instead of being refused by the host.
  
  `normalizeActions` and `normalizeButtonProp` are exported, for a host that queues property writes (an offline outbox).
- e948fe5: Formula errors and the full function catalog:
  
  - A source may give `formulaErrors` (`Ref<Record<propId, FormulaCellError>>`: `message`, `start`, `end`, `code`,
    `propId`): the cells of a formula that does not compile show the error and where it is (`⚠ Unknown function 'x' (at
    6–12)`, or `in “Other formula”` when the error is in a formula it reads) instead of an empty value.
  - `FormulaCheck` errors may carry `end`: the formula editor highlights the part of the expression the error is about
    (`position` … `end`) under the text area.
  - The formula editor's catalog is the whole formula language (new `formula-catalog` module, also exported as
    `@toantranmei/database-block/formula-catalog` and from the root: `FORMULA_FUNCTIONS`, `FORMULA_GROUPS`,
    `suggestFormulaFunctions`): syntax (`? :`, `[ ]`, `current`, `index`), lists and lambdas, text (regex, padding,
    styles, links, number formats), math, dates (`parseDate`, `fromTimestamp`, `timestamp`, `weekday`, `date`,
    `quarters`, Moment `formatDate` tokens), logic and people (`name`, `email`), each with a one-line signature and an
    example; group names in vi / en / zh. Typing a name suggests the functions it starts (a click completes the word).
  - A formula with `config.replace_literal` (a host's older formula whose `replace` / `replaceAll` patterns are plain
    text) shows a note in the property editor with "Use regex", which sets `replace_literal: false` and checks again.
  - `FormulaCheck` errors may carry `propId` (the error is in another formula this one reads): the editor names it
    instead of marking the expression. Suggestions read words with any letters (`việc`) and stay off inside a text
    literal.
- c479fd2: Formula cells draw styled text: a row may carry `styled` (`Row.styled[propId]`, type `StyledText`: `text`, `b`, `i`,
  `u`, `s`, `c`, palette `color` / `background`, `link`), what Notion's `style()`, `unstyle()` and `link()` give. The
  cell shows the text with its styles and colors; a link opens only when it is an `http(s):` or `mailto:` URL (anything
  else is shown as text). `computed[propId]` stays the plain text, which sorting, filtering, copying and the static HTML
  render keep using. Feed cards now pass the row to their cells too.
  
  `validateFormula(expression, prop?)` now also receives the property being edited (`{ id, config }`, config as edited
  so far), so a host can check a formula the way it computes it (e.g. a host flag in its config).
- 135c112: Linked database blocks: a `databaseView` node may list its own views (`views`), shown as its tabs; views marked
  `linked` stay out of the database's other blocks and its full page, and a view added from a linked block's tabs joins
  its list. Boards can group by a formula. The static renderer follows the block's views and `show_title`. Columns keep
  a `widthRatio` each (Notion's column widths) and lay the row out by them, in the editor and the static renderer.
- 0c53f08: Callouts take a text color (`blockColor`, like other blocks) and a `default` color: no fill, a thin border (Notion's
  default callout and a callout with a text color).
  
  Page links take block colors (`blockBg`, `blockColor`: Notion's gray page boxes), in the editor and the static
  renderer.
  
  Groups may carry a `total` (rows of the whole database): "Hide empty groups" hides only the groups no row of the
  database is in, so a board keeps the columns its filter empties (Notion's). The memory source gives every value of
  the database as a group.
  
  List view like Notion's: the title takes the room on the left, the properties sit compact on the right, each in a
  box that truncates (its text as a tooltip), on one line (token `database.listPropMaxWidth`).
  
  Image icons: a callout or page-link icon that is an image URL (`/api/v1/files/<id>`, http(s); `iconImageSrc`) shows
  as the image, in the editor and the static renderer. Database views show each row page's icon before its title
  (`Row.icon`, else `RowPreview.icon` from `source.rowPreview`): one reader per block, shared with the card previews,
  batched for the rows on screen (`DbContext.rowIcon`, `DbContext.rowPreview`).
- 44c1fd5: Row icons are row data: the views show `Row.icon` (returned with the rows) before each title and no longer ask
  `source.rowPreview` for icons (`RowPreview.icon` is not read any more). `rowPreview` is asked only for what a card
  shows of the page itself (gallery `page_cover` / `page_content`, feed posts). A duplicated row keeps its icon
  (`createRow({ icon })`, ignored by older sources).
  
  The database title shows an image icon (`meta.icon_image`, Notion's uploaded icons) instead of its emoji; the static
  renderer draws image icons of the database, of row titles and of database link rows (token
  `database.iconImageSize`).
  
  Page mentions show the mentioned page's icon (an image, else an emoji, else the page glyph): the editor asks the host
  (`mention.configure({ pageIcon })`), the static renderer reads `resolveLink(id).icon`. Breadcrumb items show an icon
  that is an image URL as the image.
- 415d269: The filter / sort chip bar stays hidden until asked, like Notion: a view's saved filters and sorts show as
  highlighted toolbar icons, and a click on one shows or hides the chips (`ui.filterBar` in the database context).
  With no rule of its kind yet the icon opens its builder; the viewer's own changes show the bar (with Reset / Save),
  and it stays after they are saved.
  
  List rows keep each shown property whole and leave out those that do not fit on the line (they wrap and every line
  past the first is clipped), instead of squeezing every property to a sliver in a narrow column.
  
  A filter chip says its operator unless it is the plain match: "Status: is not Alumni", "Tags: does not contain …"
  (it read "Status: Alumni" for a negated filter).
  
  Select and status options are Notion's tags: a stronger background with dark text in light mode, a saturated one
  with light text in dark mode (new palette tokens `palette.<color>.tagBg` / `tagText`, handed on by `[data-color]` as
  `--me-tint-tag-bg` / `--me-tint-tag-text`); a status dot keeps its color. With "Color columns", cards take a lighter
  tint of their column, and a default-colored tag stays default inside a colored column.
  
  Board columns, and the end of tables, lists and galleries, say "+ New page" like Notion (`m.newPage`; the toolbar
  keeps "New"); an empty column shows it as a card-sized box.
  
  A table in a column of a column layout no longer bleeds out of it (it ran under the next column): the bleed stops
  at `[data-type="column"]` (or a host's `data-me-bleed-stop`), and the table scrolls sideways inside its column.
- d2e74e5: Gallery and board cards keep their title. A card with many properties used to squeeze its title to nothing: the
  title was a flex item with `overflow: hidden`, so it shrank to zero inside the card's fixed height. The title now
  never shrinks and wraps like Notion's. A gallery card is as tall as what it shows: each line of the virtualized grid
  is measured, its cards share the tallest card's height, and the estimate is only their minimum.
  
  Inline gallery, list and board views lie in the page flow like Notion's, inside a column too, with no scroll box of
  their own (`.me-db-scroll.is-flow`). Gallery and list show `load_limit` items (default 50) and then "Load more", as
  inline tables already did. `load_limit: 0` keeps the old scroll box. The setting is in the view settings of
  galleries and lists. Full-page views keep their scroll area.
  
  Relation cells show the related rows' titles from `Row.titles`, which the source returns with the rows (any
  database). A row whose title is unknown (deleted, or out of the viewer's reach) is left out, never shown as its id.
  `displayText` does the same. The memory source fills `titles`.
  
  A loading database is drawn as the layout it had last time (table lines, board columns, gallery cards, list lines,
  `ViewSkeleton`) at its last height, instead of "Loading…". The layout and height are kept per `<databaseId>:<viewId>`
  in `localStorage` (`layout.ts`, at most 300 entries), so a reload draws it too. `reservedHeights` keeps its
  `get`/`set` and is now backed by it.
  
  A page that starts with a block that is not text (a page link, a database, an embed) no longer opens with that block
  selected. ProseMirror's start-of-document node selection painted it with the selection highlight. Until the reader
  touches the page, that selection becomes the first text position (`InitialCaret`, part of the default extensions).
  
  Embeds keep their answer with the block: `frame` = `{ url, kind: 'iframe', src, height? } | { url, kind: 'card' }`
  (`StoredEmbed`, read with `storedResolution`). An editable block stores what `resolve` answered for a new link. A
  block with an answer for its link shows it at once and asks nothing. The static renderer uses it before `resolved`.
  An embed rendered with no answer at all is a card marked `data-embed-pending`. The new `upgradeEmbeds(root, known)`
  (in `/render`) asks the app later and frames those cards in place, so a published page never waits for a third-party
  site.
- 8bb06c6: Row templates as their own records: a source with `rowTemplates` (a `Ref<RowTemplate[]>`, ordered by the new
  `position`) plus `upsertRowTemplate` / `deleteRowTemplate` keeps each template separately (last-write-wins each,
  instead of the whole list in the title property's `config.templates`). With it, a template's page content is the page
  with the template's id: "New ▾ → template" and the default template call `copyRowBody(template.id, row)`, and the
  row menu's "Save as template" (`db.saveRowAsTemplate(rowId, name, values)`) copies the row's page into the new template
  with `copyRowBody(row, template.id)`. Templates still change while the database is locked (they need "edit"). A new
  row keeps only the template cells of live, writable properties. Sources without `rowTemplates` work as before;
  `createMemorySource({ rowTemplates })` gives the in-memory source the new behaviour.

### Patch Changes

- 50bacdb: `button` block: an `open_url` step opens `mailto:` and `tel:` links as well as http(s), the same schemes a database
  button opens and the server keeps (before, only http(s) opened). New export: `buttonUrl(raw)`.
  
  Database buttons and automations: the row an `add_row` step makes uses no row template, the default one included (as
  Notion's "Add page" step). Before, it took the default template's cells but not its page.
- Updated dependencies [50bacdb]
- Updated dependencies [ba44ffb]
- Updated dependencies [135c112]
- Updated dependencies [77e4dd9]
- Updated dependencies [0c53f08]
- Updated dependencies [44c1fd5]
- Updated dependencies [415d269]
- Updated dependencies [d2e74e5]
  - @toantranmei/editor@0.5.0
  - @toantranmei/chart-block@0.1.2

## 0.3.2

### Patch Changes

- 08f36e5: A database created from the slash menu is no longer left selected (it showed the block-selection highlight until you clicked another block). Like Notion, the caret leaves the block and an inline database's title takes the focus so you can name it right away.
- 08f36e5: Database title row like Notion: a 24px title as wide as its text with no rule under it (focused or not), "+" (add view) right after it on hover, and — with a single view — no tab bar: the toolbar sits at the end of the title row and the table starts right under it. The row handle and checkbox now sit in the page margin when there is room, so the first column lines up with the title and the page text. New token `database.headerRowHeight`; `database.titleSize` is now 24px.
  
  The title row gets Notion's "⋯" menu (copy link to view, duplicate view, view database, edit title, edit icon, edit layout, hide title), and "+" (add view, in the title row or the tab bar) opens Notion's "Add a new view" grid: 4 columns of layouts, icon over name. New tokens `database.addViewWidth` and `database.addViewTileHeight`.
- 08f36e5: "+" in the table header opens Notion's menu: "Type property name…" over the header row (focused), then "Select type" with the types in two columns, in three groups (basic, advanced, automatic), 404px wide. Picking a type creates the property and closes the menu (Enter in the name makes a text property; Escape creates nothing); it is set up from its column menu. A popover over its anchor stays there and scrolls when the window is short instead of jumping up. Lists that scroll inside a popover (block menu search, mention results, emoji grid, relation databases) share `.me-popover-scroll`: only vertical, scrollbar at the popover's edge. Editor tokens: `database.newPropWidth`, `database.propEditorWidth`.
- 08f36e5: Options of select / multi-select / status work as in Notion. The column menu's "Edit property ›" opens the options beside it (the menu stays open): "Sort  Manual ›", the options as colored tags with a drag handle and "›", "+ Add an option"; status lists them under To-do / In progress / Complete with "+" per group and the default marked. An option opens its own menu (name, Delete, Set as default and Group › for status, Colors), the same menu as "…" in a cell (now also for status). Name and description fields of the property editor are no longer squashed.
  
  The column menu focuses its name field when it opens, the caret after the name, as in Notion.
- 08f36e5: Database menus and popovers show all their items, as Notion's: no fixed height. Only when the window is too short does the popover shrink to the room below its anchor (or above, whichever is larger) and scroll, with its scrollbar at its edge instead of inside the padding.
  
  While a database menu or popover is open the page no longer scrolls under it (as in Notion): the wheel only scrolls a popover that can scroll that way, and if the page scrolls anyway (its scrollbar dragged) the popover follows its column. The wheel over an inline table scrolls the page again (the table scrolls sideways only).
- 08f36e5: Dragging table rows works like Notion and no longer stutters: it runs on pointer events (not HTML5 drag and drop) and hit tests once per frame, so a move re-renders nothing but one line. The row stays in place, selected; a see-through copy of the whole row (frozen columns included) follows the pointer; one blue line shows where it lands; the page or a full-page table scrolls when the pointer nears an edge; Escape cancels; a click on the handle without moving still opens the row menu. Editor tokens: `database.dragGhostOpacity` (0.4) and `database.dragGhostZ`. The block now needs `@toantranmei/editor` 0.4.1.
- 08f36e5: Tables scroll like Notion's. A table that grows with its rows no longer shows a second, vertical scrollbar when it also scrolls sideways (its height includes the sideways scrollbar). The table's scroll area reaches out to the edges of the page's scroll area, so the sideways scrollbar spans the page and a full-page table's vertical scrollbar sits at the page edge, while the columns stay in line with the text; row lines start at the first column. The area is the nearest ancestor that scrolls or carries `data-me-bleed-root` (mark the main column of a page that scrolls the document); `bleed: false` in the block options turns it off.

## 0.3.1

### Patch Changes

- 11827b6: Every call to the `DatabaseSource` gets plain data (no Vue proxies). A host that posts writes to a worker (`postMessage`) failed with `DataCloneError` on a new select / multi-select / status property, so the column was never added.
  
  Option picker: the "…" of an option sits at the right edge (also when the option isn't selected), the rename field of an option's menu has its full height, and the color list is titled "Color" (it said "Default").

## 0.3.0

### Minor Changes

- 14dcd6f: Cards, icons and sub-items:
  
  - Board / gallery card preview: Page cover and Page content (optional `source.rowPreview(rowIds)`, batched for the cards shown) besides None and a files property; card layout List / Compact (`config.card.layout`).
  - Row page icons (`Row.icon`, emoji or image URL) before the title in table, list, board, gallery and the static render; view option Show page icon (`config.show_page_icon`).
  - View tabs: an icon (`config.icon`) set from the tab menu, and Display as Icon and name / Icon only (`config.tab_display`).
  - Sub-items in list (nested ▸, any depth) and board ("N sub-items" on a parent card); Show sub-items as Nested / Flattened list (`config.sub_items_display`) in table, list and board. Relation cells pointing at rows of the same database show their titles once those rows were read.
- 4a730e9: Feed and dashboard views, drafts that persist:
  
  - Feed view (`type: 'feed'`): rows as posts (author / created time, `config.card.props`, page content preview from the new optional `source.rowPreview(rowIds)`, `config.feed_preview`), pages of `config.load_limit` (default 10) with Load more, infinite scroll on a full page or with no limit.
  - Dashboard view (`type: 'dashboard'`): `config.widgets`, chart and number widgets in a grid, each with its own filter on top of the view's; add, remove, reorder, half / full width, edit in a popover. `source.chart(viewId, query?)` takes an optional widget query (`ChartQuery`).
  - Viewers' unsaved filter / sorts survive reloads: `options.draftStore` (default `localStorage`, per `options.userId`, database and view; `false` for session only), `localDraftStore` exported.
- b4e84ab: Notion parity round for the database block:
  
  - Filters: Is empty / Is not empty for every type, Files filterable, status filters by group, a filter bar with a chip per sort and filter, and the viewer's unsaved filter / sorts (`RowQuery.filter` / `sorts`) with Reset and Save for everyone.
  - Rows: row menu (⋮⋮ click, right-click, bulk ⋯) with open in side / center / full page, edit a property of every selected row, duplicate (⌘D), copy link (`options.rowUrl`), save as template, add sub-item, delete; undo / redo (⌘Z, ⌘⇧Z) of data writes (`source.restoreRows` when present).
  - Properties: the editor saves as you edit; options drag to reorder, sort A → Z / Z → A, swatch colors; status options under their groups with set as default and move to group; number shown as bar / ring, currency list; full / short dates, 12 / 24 hour; URL host only; relation database picker (`source.searchDatabases`) and limit; rollup targets of another database (`source.propsOf`); person / files limit; descriptions; a formula editor with a catalog of properties and functions.
  - Views: header menu Group and Calculate; group sort / hide / reorder, no-value group last; conditional colors; calendar week view and wrapped titles; timeline quarter / year scales; table vertical lines, load limit with Load more, sub-items; form view; property visibility with search, drag and shown / hidden; lock database (`meta.locked`); copy link to view (`options.viewUrl`); row templates (title property `config.templates`); show / hide the database title.
  - Button property (`type: 'button'`, `config: { label?, actions }`): edit properties of the row (today / now / me), add a page (optionally opened), open a URL, show a confirmation; one undo step per click; the signed-in person comes from the optional `source.currentUserId`.
  - Automations (View settings → Automations, title property `config.automations`): when a page is added or a property is edited (optionally only to a matching value), edit properties of that page or add a page; run by the block right after this client's own write, in the same undo step, never re-triggered by their own writes.
  - Look: switches, grey pill tabs, faint toolbar until hovered, status dots, popovers kept on screen.

## 0.2.0

### Minor Changes

- 70c4afc: Static render: row titles can link to the row's page. `databaseRenderers({ rowHref })` /
  `databaseBlockRenderWith({ rowHref })` with `rowHref(databaseId, rowId) => string | null` render the title cell as
  `<a class="me-db-row-link" href>`; `renderStaticDatabase` takes an optional `rowHref(rowId)`.
- 28d9509: Presence: the caret stays while focus is elsewhere on the page (cleared on read-only, unmount, or a tab hidden for
  over a minute, restored when visible); typing re-shows the label (`cursor.activity`); labels darken their colour
  for 4.5:1 white text (`labelBackground`). Uploads: new attr `uploadStartedAt`; only the uploading tab shows progress
  and Delete / Retry, others "Uploading…", and after 2 minutes without an owner "Upload interrupted" with Delete
  (`uploadState`, `UPLOAD_STALE_MS`, message `uploadInterrupted`); a duplicated placeholder gets its own state; Word's
  `file:` images are uploaded from the clipboard in place; drops over gaps use the block geometry (`blockAtPoint`,
  `blockGapAtPoint`). `renderTokensStyle` also drops values with comments or backslashes. Database: the row link sits on
  the title property (or a leading cell without one); loading keeps the view's last height or `database.loadingHeight`.

### Patch Changes

- d48d595: Duplicate-placeholder cleanup recognises any `y-sync$…` meta (y-tiptap loaded twice) and never runs on sync
  transactions; presence raises `activity` at most once a second; FileDrop's fallback drop position uses BlockDrop's
  configured containers; "interrupted" uploads count from when this tab first saw them (clock skew, `uploadStaleAt`);
  the database chunk-loading placeholder carries a screen-reader "Loading…" in the editor's locale.
- Updated dependencies [0fe3868]
- Updated dependencies [c90937c]
- Updated dependencies [28d9509]
- Updated dependencies [d48d595]
- Updated dependencies [6681cb8]
- Updated dependencies [4edb914]
- Updated dependencies [e76a340]
- Updated dependencies [70c4afc]
  - @toantranmei/editor@0.4.0
  - @toantranmei/chart-block@0.1.1

## 0.1.0

### Minor Changes

- 311ead3: Notion parity for databases.
  
  - **Open pages in** side peek / center peek / full page per view (`config.open_in`). Rows open through
    `options.openRow(databaseId, rowId, mode, event?)` when set, else `source.openRow(rowId, mode)` (new optional
    second argument; sources that ignore it keep working). `<DatabaseView>` emits `openRow(rowId, mode, event?)`.
    Cmd / Ctrl-click asks for `full_page`. Hover "OPEN" button on the title cell shows the mode.
  - **Title** reads `source.meta.title` and saves while typing (debounced) and on blur; remote renames show up.
    New `showTitle` prop: by default shown inline and **hidden with `full`** (the host page header shows the title);
    emits `update:title`.
  - **Toolbar**: compact icon buttons (filter / sort with active badges, group, properties, search, view options) and a
    "New" split button (add to top / bottom, open mode); narrow databases keep icons only, tabs scroll on one line.
  - **View options** for every layout: layout switcher (keeps filters, sorts, widths…), table wrap all / freeze first
    column, board card cover / size / fit image / color columns, gallery cover / size / fit image, calendar weekends,
    timeline dates / scale / title column, chart and pivot setup, "Open pages in".
  - **Table**: header menu adds wrap text, freeze up to this column (`config.freeze`), insert left / right, duplicate
    property; wrapped columns grow rows (measured only while wrapping); Shift-click checkbox ranges; floating
    selection bar (delete / clear); "New" can add to the top (`createRow({ after: null })`).
  - **Board** image covers and sizes; **gallery** "New" card and image placeholder; **list** "New" row; list and gallery
    heights follow their content.
- 59f6faa: Notion-style databases and charts.
  
  **@toantranmei/database-block** (new)
  
  - `databaseBlock.configure({ source, createDatabase, open? })`: `databaseView` node (atom, `databaseId`, `viewId`,
    `inline`, block id) rendering a database from the app's `DatabaseSource` (notes contract 1.7). Slash items
    "Database – inline" / "Database – full page" (vi / en / zh).
  - Title, view tabs (add / rename / duplicate / delete), toolbar (filter builder with And / Or groups and the
    contract operators per type, sorts, group by, property visibility, search, New).
  - Table on TanStack Table + TanStack Virtual: rows and columns virtualized, only visible windows requested
    (`rows(viewId, { offset, limit })`, refetched on `version`), sticky header / first column, resize and reorder
    columns, per-type cell editors, spreadsheet keyboard, TSV copy / paste (creates rows), footer calculations, row
    reorder (`moveRow`), select + delete, open row. 100k rows scroll at ~60 fps.
  - Board, calendar, timeline, gallery, list, chart (via chart-block) and pivot views; property menu (rename, edit,
    change type with a lossy warning, hide, sort, filter, delete) and "add property" with formula check.
  - `<DatabaseView>` for full-page databases; `@toantranmei/database-block/memory` in-memory source for demos / tests.
  - Static HTML: a `render` hook (read-only table from `data.databases[databaseId]`) and a DOM-free
    `@toantranmei/database-block/render` entry (`databaseBlockRender`).
  - Optional source additions: `validateFormula`, `rowsInRange`, and a `{ search }` query argument.
  
  **@toantranmei/chart-block** (new)
  
  - `<DatabaseChart :data :config>` (bar, line, area, pie, donut, scatter; stacked; LTTB above 5000 points) with
    ECharts imported per module and loaded lazily; colors from the editor tokens, light / dark.
  - Standalone `chart` block (`{ data: { columns, rows }, config }`) with an inline data grid, CSV paste and settings.
  
  **@toantranmei/editor**
  
  - New design tokens `component.database.*` and `component.chart.*`.
  - `scripts/check-styles.mjs` takes a source directory, so block packages run the token check on their own sources.

### Patch Changes

- 343e181: Fixes found by the ai-factory /notes kitchen-sink page.
  
  - **editor:** redo in collaboration mode; code blocks without a language stay `null`; Tab / Shift-Tab indent and
    outdent the right lines in code blocks; unsafe image sources are never loaded or opened; the file block accepts
    same-origin upload paths; Mermaid diagrams render independently and keep the last good diagram while the code is
    invalid; menus at the caret ignore a resting pointer; mention links and avatars go through `safeUrl`; image link
    actions tell same-origin from other hosts.
  - **editor, Markdown paste:** pasted Markdown text becomes blocks (linear parsers, no paste rules, bounded inline
    nesting, 100 KB cap).
  - **editor, collaboration:** first render once per binding and view, no editing before sync, a sticky read-only
    fallback; `@tiptap/y-tiptap` pinned to 3.0.11.
  - **database-block:** no chart / pivot query without axes; a pivot without rows or columns still shows its grand total.
- Updated dependencies [59f6faa]
  - @toantranmei/chart-block@0.1.0
