---
'@toantranmei/editor': minor
'@toantranmei/page-block': minor
'@toantranmei/database-block': patch
---

Notion parity fixes from the /notes review:

- Floating outline: with many headings the panel scrolls instead of squashing its entries to nothing, and the bars
  stop at the panel's height.
- Columns keep a `widthRatio` each (Notion's column widths) and lay the row out by it; drag the gap between two
  columns to resize them (one undo step). A new column dropped beside a row resets it to equal widths.
- Inline databases inside a column stay within the column (no bleed over the neighbouring columns); a narrow title
  row wraps its actions under the title.
- Selection box: press on the page background beside or below the text and drag to select the blocks it crosses
  (then ⌘C, ⌘X, Backspace, the block menu).
- Dropping blocks (⋮⋮) onto a link to a page moves them into that page: `pageBlock` option `moveBlocksInto(pageId,
  blocks)`, with `onBlocksMoved(outcome, blocks)` and `canMoveBlock(node)`; the blocks leave this page only once the
  target has them (child pages, databases, synced blocks and uploads in progress never move). `appendToDocument` and
  `removeFromDocument` (collaboration) add blocks to or take them out of another Yjs document.
- Calendar view: always shows the month (empty when nothing has a date); without a date property it uses another
  date-like property, or shows a hint with "Add a date property".
