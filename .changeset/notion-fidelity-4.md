---
'@toantranmei/editor': minor
'@toantranmei/database-block': minor
---

Row icons are row data: the views show `Row.icon` (returned with the rows) before each title and no longer ask
`source.rowPreview` for icons (`RowPreview.icon` is not read any more). `rowPreview` is asked only for what a card
shows of the page itself (gallery `page_cover` / `page_content`, feed posts). A duplicated row keeps its icon
(`createRow({ icon })`, ignored by older sources).

The database title shows an image icon (`meta.icon_image`, Notion's uploaded icons) instead of its emoji; the static
renderer draws image icons of the database, of row titles and of database link rows (token
`database.iconImageSize`).

Page mentions show the mentioned page's icon (an image, else an emoji, else the page glyph): the editor asks the host
(`mention.configure({ pageIcon })`), the static renderer reads `resolveLink(id).icon`. Breadcrumb items show an icon
that is an image URL as the image.
