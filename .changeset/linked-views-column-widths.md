---
'@toantranmei/database-block': minor
'@toantranmei/editor': minor
---

Linked database blocks: a `databaseView` node may list its own views (`views`), shown as its tabs; views marked
`linked` stay out of the database's other blocks and its full page, and a view added from a linked block's tabs joins
its list. Boards can group by a formula. The static renderer follows the block's views and `show_title`. Columns keep
a `widthRatio` each (Notion's column widths) and lay the row out by them, in the editor and the static renderer.
