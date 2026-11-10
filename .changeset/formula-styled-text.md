---
"@toantranmei/database-block": minor
---

Formula cells draw styled text: a row may carry `styled` (`Row.styled[propId]`, type `StyledText`: `text`, `b`, `i`,
`u`, `s`, `c`, palette `color` / `background`, `link`), what Notion's `style()`, `unstyle()` and `link()` give. The
cell shows the text with its styles and colors; a link opens only when it is an `http(s):` or `mailto:` URL (anything
else is shown as text). `computed[propId]` stays the plain text, which sorting, filtering, copying and the static HTML
render keep using. Feed cards now pass the row to their cells too.

`validateFormula(expression, prop?)` now also receives the property being edited (`{ id, config }`, config as edited
so far), so a host can check a formula the way it computes it (e.g. a host flag in its config).
