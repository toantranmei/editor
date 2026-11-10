---
"@toantranmei/database-block": minor
---

Button properties (and automations) use the steps of the `button` block: `set_values` is now `set_props`, and an
`add_row` carries `database_id` (the database it adds to; the block still adds to its own). `open_url` keeps its
`prop` (the URL property to open) and a typed URL is saved with its scheme (`example.com` becomes
`https://example.com`). Steps saved the old way are read as the new ones and rewritten the next time the property is
saved, so a host can validate the property's config with one schema (`notes_core::schema::ButtonAction` in Notee).
New exports: `normalizeActions`; `newAction(type, databaseId)`. "Today" a button writes stays the user's local date.

Every property write of the block now carries steps in that schema (`stepsForSave`, `normalizeButtonProp`): a rename or
copy of an older button no longer sends `set_values`, and a typed URL that can't be opened (`ftp:`, `localhost:3000`,
`javascript:`) is saved empty with a hint instead of being refused by the host.

`normalizeActions` and `normalizeButtonProp` are exported, for a host that queues property writes (an offline outbox).
