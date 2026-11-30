---
"@toantranmei/database-block": minor
---

Row templates as their own records: a source with `rowTemplates` (a `Ref<RowTemplate[]>`, ordered by the new
`position`) plus `upsertRowTemplate` / `deleteRowTemplate` keeps each template separately (last-write-wins each,
instead of the whole list in the title property's `config.templates`). With it, a template's page content is the page
with the template's id: "New ▾ → template" and the default template call `copyRowBody(template.id, row)`, and the
row menu's "Save as template" (`db.saveRowAsTemplate(rowId, name, values)`) copies the row's page into the new template
with `copyRowBody(row, template.id)`. Templates still change while the database is locked (they need "edit"). A new
row keeps only the template cells of live, writable properties. Sources without `rowTemplates` work as before;
`createMemorySource({ rowTemplates })` gives the in-memory source the new behaviour.
