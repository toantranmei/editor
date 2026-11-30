# @toantranmei/editor

## 0.5.0

### Minor Changes

- ba44ffb: Embeds like Notion: `embed.configure({ resolve })` asks the app what a link of a host outside `hosts` shows
  (`EmbedResolution`: `{ kind: 'iframe', src, height? }` when its publisher offers an embed or lets the page be framed,
  `{ kind: 'card' }` otherwise). The block shows its bookmark card until the answer comes and is framed with the
  answer's `src` (its height too, unless the block was resized); a link pasted into an empty embed stays an embed
  when `resolve` is set (without it, another host still becomes a bookmark). The static renderer takes the answers as
  the embed block's `resolved` option (by the block's `src`). `resolvedFrame()` keeps only `https://` frames and
  heights within 50 to 2000 px.
  
  The embed sandbox is `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms` (links
  open in new tabs that work, forms submit; never `allow-top-navigation`), and the editor's frames load lazily like the
  renderer's.
- 135c112: Linked database blocks: a `databaseView` node may list its own views (`views`), shown as its tabs; views marked
  `linked` stay out of the database's other blocks and its full page, and a view added from a linked block's tabs joins
  its list. Boards can group by a formula. The static renderer follows the block's views and `show_title`. Columns keep
  a `widthRatio` each (Notion's column widths) and lay the row out by them, in the editor and the static renderer.
- 77e4dd9: Notion blocks: `toggleHeading` (its own node, level 1–3, folds its content; toggles with a `level` still load), web
  `bookmark` (a link card; `bookmark.configure({ fetchMeta })` fills in title, description, image and favicon, giving up
  after 5 s), `breadcrumb` (the page path from `breadcrumb.configure({ path, open })`) and `button` (label + actions
  `insert_blocks`, `add_row`, `set_props`, `open_url`, `open_page`; `insert_blocks` and `open_url` run in the editor,
  the others through `button.configure({ onAction })`). `embed` gains `kind` (`video`, `audio`, `pdf`, `iframe`),
  `fileId` and `width`; iframes use the sandbox `allow-scripts allow-same-origin allow-popups` and show only the hosts of
  `embed.configure({ hosts })` (default `DEFAULT_EMBED_HOSTS`: YouTube, Vimeo, Loom, Figma, Google Maps, CodePen,
  Miro), other links become bookmark cards. The static renderer draws all of them read-only; `embedHostAllowed` and
  `embedFrameSources` (CSP `frame-src`) come from `@toantranmei/editor/render`. Pasted `<details><summary>## …` Markdown
  becomes a toggle heading. The toggle arrow no longer drops the block's other attributes.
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

### Patch Changes

- 50bacdb: `button` block: an `open_url` step opens `mailto:` and `tel:` links as well as http(s), the same schemes a database
  button opens and the server keeps (before, only http(s) opened). New export: `buttonUrl(raw)`.
  
  Database buttons and automations: the row an `add_row` step makes uses no row template, the default one included (as
  Notion's "Add page" step). Before, it took the default template's cells but not its page.

## 0.4.1

### Patch Changes

- 08f36e5: Database title row like Notion: a 24px title as wide as its text with no rule under it (focused or not), "+" (add view) right after it on hover, and — with a single view — no tab bar: the toolbar sits at the end of the title row and the table starts right under it. The row handle and checkbox now sit in the page margin when there is room, so the first column lines up with the title and the page text. New token `database.headerRowHeight`; `database.titleSize` is now 24px.
  
  The title row gets Notion's "⋯" menu (copy link to view, duplicate view, view database, edit title, edit icon, edit layout, hide title), and "+" (add view, in the title row or the tab bar) opens Notion's "Add a new view" grid: 4 columns of layouts, icon over name. New tokens `database.addViewWidth` and `database.addViewTileHeight`.
- 08f36e5: "+" in the table header opens Notion's menu: "Type property name…" over the header row (focused), then "Select type" with the types in two columns, in three groups (basic, advanced, automatic), 404px wide. Picking a type creates the property and closes the menu (Enter in the name makes a text property; Escape creates nothing); it is set up from its column menu. A popover over its anchor stays there and scrolls when the window is short instead of jumping up. Lists that scroll inside a popover (block menu search, mention results, emoji grid, relation databases) share `.me-popover-scroll`: only vertical, scrollbar at the popover's edge. Editor tokens: `database.newPropWidth`, `database.propEditorWidth`.
- 08f36e5: Dragging table rows works like Notion and no longer stutters: it runs on pointer events (not HTML5 drag and drop) and hit tests once per frame, so a move re-renders nothing but one line. The row stays in place, selected; a see-through copy of the whole row (frozen columns included) follows the pointer; one blue line shows where it lands; the page or a full-page table scrolls when the pointer nears an edge; Escape cancels; a click on the handle without moving still opens the row menu. Editor tokens: `database.dragGhostOpacity` (0.4) and `database.dragGhostZ`. The block now needs `@toantranmei/editor` 0.4.1.
- 08f36e5: Scrollbars look like Notion's in the editor and everything it opens (menus, popovers, database settings): native width, a soft thumb (`--me-color-scrollbar-thumb`: Notion's tertiary text color at 50%, light `#a19e99`, dark `#7d7a75`) on a transparent track.
- 08f36e5: Tables work like Notion's simple table: the hovered row and column get a small pill on the table's left / top border that grows into a ⋮⋮ button when pointed at — click opens the row / column menu (Escape now closes it), drag moves the row / column (the moving one shows selected, a blue line shows where it lands, Escape cancels). The "+" bars sit 8px from the table, outlined. The block handle (+ ⋮⋮) keeps 18px from the block (`handle.offset`), as Notion, so a click meant for the block doesn't hit it. Table handles stay clickable over the cell toolbar. Tokens: `tableControls.*` reworked (pill / grip sizes and colors, `addGap`, `addBorder`).
- 08f36e5: A table can be selected as a whole block again (`allowTableNodeSelection`): prosemirror-tables turned the drag handle's selection of the table into a selection of its cells, so dragging a table copied it (only the cells' text was removed from the original) instead of moving it.
  
  The block handle no longer disappears while you move the pointer toward it from a lower line of a tall block (a table, an image, code): like Notion, it stays while the pointer is in the block's band left of the content, and hides when the pointer leaves it.

## 0.4.0

### Minor Changes

- 0fe3868: An upload still running when its editor is destroyed (the page was left) is no longer lost: a collaborative editor
  writes the result (`src`, or `error: 'failed'`) straight into its Yjs document when the upload ends, so every editor
  on that document, and anyone loading it later, gets the image or file. An editor opened again on the same document
  meanwhile shows the upload as this tab's (preview, progress). New `uploadsSettled(editor)`: a promise once every
  upload running for the editor wrote its result (null when none runs); for a collaborative editor it also counts
  uploads still running on its Yjs document from earlier editors (a remount, a page opened again). Keep the document open, saved and synced until then,
  e.g. `uploadsSettled(editor)?.finally(() => provider.destroy())`. A plain `v-model` editor destroyed meanwhile still
  cannot keep the result.
- c90937c: Paste or drop images and files anywhere in the editor (new core extension `FileDrop`, registered by default). Each
  image becomes an image block with an instant preview and a progress bar, other files a file block (audio / video /
  file from the mime type), several files in order; a text selection is replaced. Pastes with text or web images keep
  the regular paste. Oversize, unsupported or failed uploads stay on the block (`error: 'tooLarge' | 'badType' |
  'failed'`) with Retry / Delete. `ImageUploader` and `fileBlock`'s `upload` take an optional `onProgress(fraction)`.
  
  **Breaking:** `FileDrop` is on by default and handles pastes and drops that carry files before other paste handlers
  (priority 110): an app that handled file pastes or drops itself now gets image / file blocks instead (filter
  `FileDrop` out of `createExtensions` to keep the old behaviour).
  
  **Breaking (TypeScript):** `EditorMessages` has new required keys `image.badType`, `image.retry`,
  `image.uploadInterrupted`, `file.retry`, `file.uploadInterrupted` and `file.delete`. Callers passing a full
  `messages` object to `createExtensions` must add them; `<MeiEditor :messages>` takes a partial object and is not
  affected.
- 28d9509: Presence: the caret stays while focus is elsewhere on the page (cleared on read-only, unmount, or a tab hidden for
  over a minute, restored when visible); typing re-shows the label (`cursor.activity`); labels darken their colour
  for 4.5:1 white text (`labelBackground`). Uploads: new attr `uploadStartedAt`; only the uploading tab shows progress
  and Delete / Retry, others "Uploading…", and after 2 minutes without an owner "Upload interrupted" with Delete
  (`uploadState`, `UPLOAD_STALE_MS`, message `uploadInterrupted`); a duplicated placeholder gets its own state; Word's
  `file:` images are uploaded from the clipboard in place; drops over gaps use the block geometry (`blockAtPoint`,
  `blockGapAtPoint`). `renderTokensStyle` also drops values with comments or backslashes. Database: the row link sits on
  the title property (or a leading cell without one); loading keeps the view's last height or `database.loadingHeight`.
- 4edb914: Presence for collaborative editors: `MeiCollaboration.presence = { awareness, resolveUser }` draws remote carets
  with name labels (shown 3 s after a move, and on hover), selections (25 % tint) and the peer's active block
  (`me-peer-block`, 2px bar + 6 % tint). Names and colours come only from `resolveUser(clientId)`; the local caret is
  published to the awareness (field `cursor`, throttled to 50 ms, never while read-only). New exports from
  `@toantranmei/editor/collaboration`: `PRESENCE_COLORS` (12 colours, ≥ 3:1 on light and dark), `presenceColor(index)`,
  `scrollToPeer(editor, clientId)`, `refreshPresence(editor)`, types `MeiPresence`, `PresenceUser`.
- 70c4afc: `renderTokensStyle({ light, dark })`: server-rendered pages can follow the OS colour scheme — the default dark tokens
  and `dark` overrides apply under `@media (prefers-color-scheme: dark)` (forced `.me-light` opts out). Each part takes
  a token tree or a flat map (`'color.text'` / `'--me-color-text'`). The new form is chosen only when the object has a
  `light` key (use `{ light: {} }` for the defaults only); `renderTokensStyle(overrides)`, including dark-only
  `renderTokensStyle({ dark: {…} })`, is unchanged (class-based dark, no OS media rule). New type
  `RenderTokensOptions`. README documents which heavy blocks load on first use.

### Patch Changes

- d48d595: Duplicate-placeholder cleanup recognises any `y-sync$…` meta (y-tiptap loaded twice) and never runs on sync
  transactions; presence raises `activity` at most once a second; FileDrop's fallback drop position uses BlockDrop's
  configured containers; "interrupted" uploads count from when this tab first saw them (clock skew, `uploadStaleAt`);
  the database chunk-loading placeholder carries a screen-reader "Loading…" in the editor's locale.
- 6681cb8: Remote carets hold no text node: the word joiners around the caret are removed and the name label is drawn with `content: attr(data-name)` (`.me-peer-label[data-name]`, its `textContent` is now empty). The local caret could land in a peer's caret at the same position and the keys typed there were lost.
- e76a340: Token overrides (`renderTokensStyle` in every form, and the runtime overrides) drop names and values with `{};<>`, comments, backslashes or an unclosed quote.
  
  A dropped token logs a `console.warn` in development.
  
  **Breaking:** values containing `;` are now dropped, including `data:` URIs such as `url(data:image/png;base64,…)`; use a regular URL instead.

## 0.3.1

### Patch Changes

- 6b1d8e9: Fix open toggles (including toggles nested in an open toggle) showing closed after a reload although the document says `open: true`. The upstream Details node view opens a toggle created open with a deferred flip; if any transaction touched the toggle before that timer fired, the toggle was opened by `update()` and then flipped back to closed. The toggle node view now waits for the deferred open and then sets the state from the node's `open` attribute instead of flipping it. Clicking, persisting the attribute, keyboard and aria behaviour are unchanged.

## 0.3.0

### Minor Changes

- 3946418: Notion-style notes building blocks.
  
  **@toantranmei/editor**
  
  - New `collaboration` prop on `<MeiEditor>`: `{ document: Y.Doc, field?: string }` (field defaults to `'default'`,
    read at mount). The editor binds to the Yjs document with Tiptap's Collaboration extension and Yjs undo
    (`Mod-z`, `Mod-Shift-z`, `Mod-y`). The Y.Doc is the source of truth: `modelValue` is never loaded and
    `update:modelValue` is not emitted (no `getJSON()` per keystroke). Block ids and all built-in blocks work in
    shared documents.
  - New `change({ editor })` event on every local or remote change, without serializing the document (also emitted
    without collaboration).
  - New entry `@toantranmei/editor/collaboration` (`collaborationExtensions`, `MeiCollaboration`), loaded lazily by
    `<MeiEditor>` so editors without collaboration never load Yjs; `createExtensions` takes `undoRedo: false`.
  - `yjs` is now an optional peer dependency (install it in the app to use collaboration; one copy only).
  - Simplified Chinese locale: `locale="zh"`, exported `zh` messages, Chinese slash-menu keywords, zh emoji search,
    and Chinese date / time input (`2026年10月24日`, `下午2:30`).
  - Slash menu: an exact title or id match now ranks above blocks that only list the query as a keyword.
  - New `component.pageLink.*` design tokens (used by `@toantranmei/page-block`).
  
  **@toantranmei/page-block** (new)
  
  - `pageBlock.configure({ resolve, createPage, open, href?, search? })`: `pageLink` node (atom, draggable,
    `pageId` attribute) rendered as icon + title, with loading / untitled / not-found states; slash items "Page"
    (creates a sub-page, inserts the link, opens it) and "Link to page" (search popover). vi / en / zh.
  
  **@toantranmei/sketch-block**
  
  - Simplified Chinese UI (`zh`), following the editor's locale.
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
- 2ffb26b: Server-side rendering, comments and synced blocks.
  
  **@toantranmei/editor**
  
  - New entry `@toantranmei/editor/render`: `renderHTML(doc, { blocks, locale, resolveLink, mentionHref, katex, wrap, theme, data })`
    turns editor JSON into the editor's markup without a DOM (Node or browser), so `style.css` styles it like a
    read-only editor. Heading anchors and TOC links, lowlight highlighting, KaTeX (`renderHTMLAsync` loads it),
    `<details>` toggles, images (width, alignment, crop, caption), tables, columns, callouts, files / audio / video,
    mentions as links, sandboxed embeds and HTML blocks. Escapes all text and attributes and allow-lists URL
    schemes. Also `renderTokensStyle()`, `hydrateMermaid()`, `safeUrl`, `escapeHtml`, `highlightCode`, `hasMath`.
    ~5 ms for 1,000 blocks.
  - `defineBlock`: optional `render` (static HTML hooks for nodes / marks) and `formatActions` (selection
    bubble-menu buttons; `readOnly: true` also shows them in read-only editors, e.g. "Comment").
  - `@toantranmei/editor/collaboration`: `fillDocument(doc, json, schema, field?)` and `documentToJSON(doc, field?)`.
  - Fix: in collaboration mode the first local edit after mount was reverted (menus register plugins after the
    editor is created, which left the Yjs binding with a stale node mapping).
  - New `component.comments.*` and `component.synced.*` design tokens.
  
  **@toantranmei/page-block**
  
  - `pageLink` renders server-side through `renderHTML`'s `resolveLink`; DOM-free entry `@toantranmei/page-block/render`.
  
  **@toantranmei/comments** (new)
  
  - `comments.configure({ source, level })`: `comment` mark (`threadId`, not inclusive, overlapping, synced with Yjs),
    highlights, "Comment" bubble action (also for comment-only users in read-only editors, anchored by block id +
    quote), `<CommentsGutter>` badges per block, `<CommentsPanel>` (open / resolved, replies, edit / delete own,
    resolve / re-open, @mentions in bodies). Adapter `CommentsSource`. vi / en / zh.
  
  **@toantranmei/synced-block** (new)
  
  - `syncedBlock.configure({ doc, create, originHref?, blocks? })`: `syncedBlock` node (`sourceId`) showing a nested
    collaborative editor on the source's Y.Doc; slash item "Synced block" moves the selected blocks into a new
    source; read-only / missing states; `renderHTML` hook (`@toantranmei/synced-block/render`). vi / en / zh.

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

## 0.2.0

### Minor Changes

- 1fb950e: Export `blockNodeView`, `useScope`, `useClickOutside`, `useEditable` for block packages.

### Patch Changes

- bae80da: Callouts: "/text" on a line inside a callout (or column, toggle, table cell) keeps it in place instead of turning the whole callout into text; the icon now stays centered on the first line whatever block it is (heading, list, code…), with even top and left padding.

## 0.1.2

### Patch Changes

- bae80da: Callouts: "/text" on a line inside a callout (or column, toggle, table cell) keeps it in place instead of turning the whole callout into text; the icon now stays centered on the first line whatever block it is (heading, list, code…), with even top and left padding.
- 4182fea: Even spacing inside callouts, columns, toggles and quotes: their first and last blocks no longer keep an outer margin, so a heading or code block at the top/bottom doesn't leave more space on one side.
- f3783d0: Fix the "Type '/'…" placeholder staying on empty blocks the cursor had left (Tiptap's incremental placeholder was off by one); it now shows only on the cursor's block. Center the block handle (+ ⋮⋮) on each block's first text line, header bar, divider or top edge, and make it Notion-sized (24px buttons, 18px icons).
- 30d3c26: Read-only mode hides empty image, file, audio, video, embed, HTML and equation blocks (like Notion) instead of showing their upload/editing UI; the blocks stay in the document. The equation editor closes when switching to read-only, and clicking outside it closes it again.

## 0.1.1

### Patch Changes

- db6794b: Docs: how to match a shadcn/ui + Tailwind app with design tokens, and a note on Tailwind v3's unlayered preflight.
