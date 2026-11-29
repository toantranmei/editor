---
'@toantranmei/editor': minor
---

Embeds like Notion: `embed.configure({ resolve })` asks the app what a link of a host outside `hosts` shows
(`EmbedResolution`: `{ kind: 'iframe', src, height? }` when its publisher offers an embed or lets the page be framed,
`{ kind: 'card' }` otherwise). The block shows its bookmark card until the answer comes and is framed with the
answer's `src` (its height too, unless the block was resized); a link pasted into an empty embed stays an embed
when `resolve` is set (without it, another host still becomes a bookmark). The static renderer takes the answers as
the embed block's `resolved` option (by the block's `src`). `resolvedFrame()` keeps only `https://` frames and
heights within 50 to 2000 px.

The embed sandbox is `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms` (links
open in new tabs that work, forms submit; never `allow-top-navigation`), and the editor's frames load lazily like the
renderer's.
