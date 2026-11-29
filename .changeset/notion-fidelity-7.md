---
'@toantranmei/editor': minor
'@toantranmei/database-block': minor
---

Gallery and board cards keep their title. A card with many properties used to squeeze its title to nothing: the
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
