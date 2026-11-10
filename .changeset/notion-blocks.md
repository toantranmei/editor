---
"@toantranmei/editor": minor
---

Notion blocks: `toggleHeading` (its own node, level 1–3, folds its content; toggles with a `level` still load), web
`bookmark` (a link card; `bookmark.configure({ fetchMeta })` fills in title, description, image and favicon, giving up
after 5 s), `breadcrumb` (the page path from `breadcrumb.configure({ path, open })`) and `button` (label + actions
`insert_blocks`, `add_row`, `set_props`, `open_url`, `open_page`; `insert_blocks` and `open_url` run in the editor,
the others through `button.configure({ onAction })`). `embed` gains `kind` (`video`, `audio`, `pdf`, `iframe`),
`fileId` and `width`; iframes use the sandbox `allow-scripts allow-same-origin allow-popups` and show only the hosts of
`embed.configure({ hosts })` (default `DEFAULT_EMBED_HOSTS`: YouTube, Vimeo, Loom, Figma, Google Maps, CodePen,
Miro), other links become bookmark cards. The static renderer draws all of them read-only; `embedHostAllowed` and
`embedFrameSources` (CSP `frame-src`) come from `@toantranmei/editor/render`. Pasted `<details><summary>## …` Markdown
becomes a toggle heading. The toggle arrow no longer drops the block's other attributes.
