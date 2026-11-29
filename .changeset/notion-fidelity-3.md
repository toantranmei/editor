---
'@toantranmei/editor': minor
'@toantranmei/page-block': minor
'@toantranmei/database-block': minor
---

Callouts take a text color (`blockColor`, like other blocks) and a `default` color: no fill, a thin border (Notion's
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
