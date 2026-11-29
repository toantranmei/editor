---
'@toantranmei/editor': minor
'@toantranmei/database-block': minor
---

The filter / sort chip bar stays hidden until asked, like Notion: a view's saved filters and sorts show as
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
