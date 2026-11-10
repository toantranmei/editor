---
"@toantranmei/editor": patch
"@toantranmei/database-block": patch
---

`button` block: an `open_url` step opens `mailto:` and `tel:` links as well as http(s), the same schemes a database
button opens and the server keeps (before, only http(s) opened). New export: `buttonUrl(raw)`.

Database buttons and automations: the row an `add_row` step makes uses no row template, the default one included (as
Notion's "Add page" step). Before, it took the default template's cells but not its page.
