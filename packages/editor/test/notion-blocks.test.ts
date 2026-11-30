// Notion parity blocks (spec 2026-11-09 notes templates §10.1): toggleHeading, bookmark, embed, breadcrumb, button.
// Each node: created from the slash menu / its command, its clipboard HTML and Markdown read back, Yjs round trip.
import { Editor, type JSONContent } from '@tiptap/vue-3'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import * as Y from 'yjs'
import { collaborationExtensions } from '../src/collaboration'
import MeiEditor from '../src/components/MeiEditor.vue'
import { createExtensions } from '../src/extensions'
import { bookmark, breadcrumb, button, defaultBlocks, embed } from '../src/blocks'
import { text } from '../src/blocks/basic'
import type { BlockDefinition } from '../src/define-block'
import { DEFAULT_EMBED_HOSTS, embedFrameSources, embedHostAllowed, embedKindOf, resolvedFrame } from '../src/extensions/embed-url'
import { buttonUrl, validButtonActions } from '../src/extensions/button-actions'
import { markdownToBlocks } from '../src/extensions/markdown-paste'
import { renderHTML, upgradeEmbeds } from '../src/render'

const editors: Editor[] = []
const wrappers: { unmount: () => void }[] = []
afterEach(() => {
  for (const e of editors.splice(0)) e.destroy()
  for (const w of wrappers.splice(0)) w.unmount()
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const allBlocks = (extra: BlockDefinition[] = []) => [text, ...extra, ...defaultBlocks, breadcrumb, button]
  .filter((b, i, all) => all.findIndex(o => o.name === b.name) === i)

function mountEditor(opts: { content?: JSONContent, blocks?: BlockDefinition[], ydoc?: Y.Doc, editable?: boolean } = {}) {
  const element = document.createElement('div')
  document.body.append(element)
  const editor = new Editor({
    element,
    content: opts.content,
    editable: opts.editable ?? true,
    extensions: [
      ...createExtensions({ blocks: opts.blocks ?? allBlocks(), undoRedo: !opts.ydoc }),
      ...(opts.ydoc ? collaborationExtensions({ document: opts.ydoc }) : []),
    ],
  })
  editors.push(editor)
  return editor
}

/** A mounted <MeiEditor> (Vue node views render only inside it). */
async function mountView(content: JSONContent | null, blocks: BlockDefinition[] = allBlocks()): Promise<Editor> {
  const wrapper = mount(MeiEditor, { props: { modelValue: content, outline: false, blocks }, attachTo: document.body })
  wrappers.push(wrapper)
  await vi.waitFor(() => expect(wrapper.emitted('ready')).toBeTruthy())
  await flushPromises()
  return (wrapper.vm as unknown as { editor: Editor }).editor
}

const settle = async () => {
  await new Promise(r => setTimeout(r, 15))
  await flushPromises()
  await nextTick()
}
const p = (t: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })
const doc = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content })
/** The document without block ids (assigned per editor), null (default) attributes and the trailing empty paragraph. */
const plain = (node: JSONContent): JSONContent => {
  const attrs = Object.fromEntries(Object.entries(node.attrs ?? {}).filter(([k, v]) => k !== 'id' && v !== null))
  let content = node.content?.map(plain)
  if (node.type === 'doc' && content && content.length > 1 && JSON.stringify(content.at(-1)) === '{"type":"paragraph"}') content = content.slice(0, -1)
  const { attrs: _a, content: _c, ...rest } = node
  return { ...rest, ...(Object.keys(attrs).length ? { attrs } : {}), ...(content ? { content } : {}) }
}
const first = (editor: Editor) => plain(editor.getJSON().content![0]!)

/** The clipboard HTML of the document read back (copy / paste between editors). */
function htmlRoundTrip(content: JSONContent): [JSONContent, JSONContent] {
  const a = mountEditor({ content })
  const b = mountEditor()
  b.commands.setContent(a.getHTML())
  return [plain(a.getJSON()), plain(b.getJSON())]
}

/** Two Y.Docs syncing like a provider: what one editor writes, the other reads. */
function yjsRoundTrip(content: JSONContent): [JSONContent, JSONContent] {
  const a = new Y.Doc()
  const b = new Y.Doc()
  a.on('update', (u: Uint8Array, origin: unknown) => origin !== 'remote' && Y.applyUpdate(b, u, 'remote'))
  b.on('update', (u: Uint8Array, origin: unknown) => origin !== 'remote' && Y.applyUpdate(a, u, 'remote'))
  const writer = mountEditor({ ydoc: a })
  const reader = mountEditor({ ydoc: b })
  writer.commands.setContent(content)
  return [plain(writer.getJSON()), plain(reader.getJSON())]
}

const TOGGLE_HEADING: JSONContent = {
  type: 'toggleHeading',
  attrs: { level: 2, open: true },
  content: [{ type: 'detailsSummary', content: [{ type: 'text', text: 'Plan' }] }, { type: 'detailsContent', content: [p('inside')] }],
}
const BOOKMARK: JSONContent = {
  type: 'bookmark',
  attrs: { url: 'https://example.com/a', title: 'Example', description: 'A page', image: 'https://example.com/og.png', favicon: 'https://example.com/f.ico' },
}
const EMBED: JSONContent = { type: 'embed', attrs: { kind: 'iframe', src: 'https://www.youtube.com/embed/abc', width: 640, height: 360 } }
const BUTTON: JSONContent = {
  type: 'button',
  attrs: { label: 'Add notes', actions: [{ type: 'insert_blocks', blocks: [p('Note: ')] }, { type: 'open_url', url: 'https://example.com' }] },
}

describe('toggleHeading', () => {
  it('slash items insert a toggleHeading of each level; clicking the arrow folds it and keeps its level', async () => {
    const editor = mountEditor({ content: doc(p('Title')) })
    editor.commands.setTextSelection(2)
    const item = editor.storage.meiConfig.items.find(i => i.id === 'toggleHeading3')!
    item.insert(editor.chain().focus()).run()
    expect(first(editor)).toMatchObject({ type: 'toggleHeading', attrs: { level: 3 } })
    expect(item.matches?.(editor.state.doc.firstChild!)).toBe(true)
    await settle()
    const arrow = editor.view.dom.querySelector<HTMLElement>('[data-type="toggleHeading"] > button')!
    arrow.click()
    expect(first(editor).attrs).toMatchObject({ level: 3, open: true })
    expect(editor.view.dom.querySelector('[data-type="toggleHeading"]')!.classList.contains('is-open')).toBe(true)
    arrow.click()
    expect(first(editor).attrs).toMatchObject({ level: 3, open: false })
    expect(editor.state.doc.firstChild!.attrs.id, 'the block id survives the click').toBeTruthy()
  })

  it('setToggleHeading on a toggle heading changes its level; unset turns it back into blocks', () => {
    const editor = mountEditor({ content: doc(TOGGLE_HEADING) })
    editor.commands.setTextSelection(3)
    editor.commands.setToggleHeading(1)
    expect(first(editor).attrs).toMatchObject({ level: 1 })
    editor.commands.unsetToggleHeading()
    expect(plain(editor.getJSON()).content!.map(n => n.content?.[0]?.text)).toEqual(['Plan', 'inside'])
  })

  it('round-trips through clipboard HTML, Markdown and Yjs; old toggles with a level still load', () => {
    const [a, b] = htmlRoundTrip(doc(TOGGLE_HEADING))
    expect(b).toEqual(a)
    expect(a.content![0]!.type).toBe('toggleHeading')
    const [w, r] = yjsRoundTrip(doc(TOGGLE_HEADING))
    expect(r).toEqual(w)
    expect(r.content![0]).toMatchObject({ type: 'toggleHeading', attrs: { level: 2, open: true } })

    // what the Markdown export writes (crates/notes-docs markdown.rs) pastes back as the same block
    const md = markdownToBlocks('<details>\n<summary>## Plan</summary>\n\ninside\n\n</details>\n')
    expect(md).toEqual([{ type: 'toggleHeading', attrs: { level: 2 }, content: [
      { type: 'detailsSummary', content: [{ type: 'text', text: 'Plan' }] }, { type: 'detailsContent', content: [p('inside')] },
    ] }])
    expect(markdownToBlocks('<details>\n<summary>Plain</summary>\nx\n</details>')[0]!.type).toBe('details')
    expect(markdownToBlocks('<details>\nnever closed')[0]!.type).toBe('paragraph')

    const legacy = mountEditor({ content: doc({ ...TOGGLE_HEADING, type: 'details' }) })
    expect(first(legacy)).toMatchObject({ type: 'details', attrs: { level: 2 } })
  })
})

/** Types `link` into the URL form of the first media block and submits it. */
async function submitLink(editor: Editor, link: string) {
  const input = editor.view.dom.querySelector<HTMLInputElement>('.me-media input')!
  input.value = link
  input.dispatchEvent(new Event('input'))
  input.form!.dispatchEvent(new Event('submit'))
}

describe('bookmark', () => {
  it('a pasted link becomes a card filled in by fetchMeta', async () => {
    const fetchMeta = vi.fn(async () => ({ title: 'Example', description: 'A page', image: 'https://example.com/og.png', favicon: 'javascript:alert(1)' }))
    const editor = await mountView(null, allBlocks([bookmark.configure({ fetchMeta })]))
    editor.storage.meiConfig.items.find(i => i.id === 'bookmark')!.insert(editor.chain().focus()).run()
    await settle()
    await submitLink(editor, 'https://example.com/a')
    await settle()
    expect(fetchMeta).toHaveBeenCalledWith('https://example.com/a', expect.any(AbortSignal))
    const node = plain(editor.getJSON().content!.find(n => n.type === 'bookmark')!)
    expect(node.attrs).toEqual({ url: 'https://example.com/a', title: 'Example', description: 'A page', image: 'https://example.com/og.png' })
    await settle()
    const card = editor.view.dom.querySelector<HTMLAnchorElement>('a.me-bookmark')!
    expect(card.getAttribute('href')).toBe('https://example.com/a')
    expect(card.textContent).toContain('Example')
  })

  it('a dead or slow link leaves the card as its URL: the preview gives up after the timeout, the editor never waits', async () => {
    let aborted = false
    const fetchMeta = vi.fn((_url: string, signal: AbortSignal) => new Promise<null>(() => signal.addEventListener('abort', () => (aborted = true))))
    const editor = await mountView(doc({ type: 'bookmark' }), allBlocks([bookmark.configure({ fetchMeta, timeout: 5000 })]))
    await settle()
    vi.useFakeTimers()
    await submitLink(editor, 'https://slow.example/x')
    await vi.advanceTimersByTimeAsync(20)
    // The URL is set at once and editing goes on while the preview runs.
    expect(first(editor).attrs).toEqual({ url: 'https://slow.example/x' })
    editor.commands.insertContentAt(editor.state.doc.content.size, p('typing'))
    expect(editor.view.dom.querySelector('a.me-bookmark')!.textContent).toContain('https://slow.example/x')
    expect(editor.view.dom.querySelector('a.me-bookmark.is-loading')).not.toBeNull()
    await vi.advanceTimersByTimeAsync(5000)
    expect(aborted).toBe(true)
    expect(first(editor).attrs).toEqual({ url: 'https://slow.example/x' })
    expect(editor.view.dom.querySelector('a.me-bookmark.is-loading')).toBeNull()
  })

  it('round-trips through clipboard HTML and Yjs', () => {
    const [a, b] = htmlRoundTrip(doc(BOOKMARK))
    expect(b).toEqual(a)
    expect(a.content![0]).toEqual(BOOKMARK)
    const [w, r] = yjsRoundTrip(doc(BOOKMARK))
    expect(r).toEqual(w)
    expect(r.content![0]).toEqual(BOOKMARK)
  })
})

describe('embed', () => {
  it('allowlist: the default hosts and their subdomains over https; paths when the entry has one', () => {
    for (const ok of ['https://www.youtube.com/embed/x', 'https://player.vimeo.com/video/1', 'https://www.loom.com/embed/a', 'https://www.figma.com/embed?url=x', 'https://www.google.com/maps/embed?pb=1', 'https://codepen.io/a/embed/b', 'https://miro.com/app/live-embed/x/'])
      expect(embedHostAllowed(ok), ok).toBe(true)
    for (const bad of ['http://www.youtube.com/embed/x', 'https://evil.com/youtube.com', 'https://youtube.com.evil.com/', 'https://www.google.com/search?q=1', 'https://www.google.com/mapsx', 'https://u:p@youtube.com/', 'javascript:alert(1)', 42])
      expect(embedHostAllowed(bad), String(bad)).toBe(false)
    expect(embedHostAllowed('https://example.org/x', ['example.org'])).toBe(true)
    expect(embedFrameSources(['youtube.com', 'google.com/maps'])).toEqual(['https://youtube.com', 'https://*.youtube.com', 'https://google.com/maps/', 'https://*.google.com/maps/'])
    expect(embedFrameSources(['bad host;'])).toEqual([])
    expect(DEFAULT_EMBED_HOSTS).toContain('miro.com')
    expect(embedKindOf('https://cdn.example/v.MP4')).toBe('video')
    expect(embedKindOf('https://cdn.example/a.pdf?x=1')).toBe('pdf')
  })

  it('a YouTube link is a sandboxed iframe; another host becomes a bookmark card', async () => {
    const editor = await mountView(doc({ type: 'embed' }))
    await settle()
    await submitLink(editor, 'https://www.youtube.com/watch?v=abc')
    await settle()
    expect(first(editor)).toEqual({ type: 'embed', attrs: { kind: 'iframe', src: 'https://www.youtube.com/embed/abc', height: 400 } })
    const frame = editor.view.dom.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms')
    expect(frame.getAttribute('loading')).toBe('lazy')
    expect(frame.getAttribute('src')).toBe('https://www.youtube.com/embed/abc')

    editor.commands.setContent(doc({ type: 'embed' }))
    await settle()
    await submitLink(editor, 'https://unknown.example/page')
    await settle()
    expect(first(editor)).toEqual({ type: 'bookmark', attrs: { url: 'https://unknown.example/page' } })
    expect(editor.view.dom.querySelector('iframe')).toBeNull()
    expect(editor.view.dom.querySelector('a.me-bookmark')!.getAttribute('href')).toBe('https://unknown.example/page')
  })

  it('documents of the first version load as iframes; hosts are configurable; media kinds get players', async () => {
    const editor = await mountView(doc(
      { type: 'embed', attrs: { src: 'https://player.vimeo.com/video/1', height: 300 } },
      { type: 'embed', attrs: { src: 'https://intranet.example/app' } },
      { type: 'embed', attrs: { kind: 'video', src: '/api/v1/files/v1' } },
    ))
    await settle()
    expect(first(editor)).toEqual({ type: 'embed', attrs: { kind: 'iframe', src: 'https://player.vimeo.com/video/1', height: 300 } })
    expect(editor.view.dom.querySelectorAll('iframe')).toHaveLength(1)
    expect(editor.view.dom.querySelector('a.me-bookmark')!.getAttribute('href')).toBe('https://intranet.example/app')
    expect(editor.view.dom.querySelector('video')!.getAttribute('src')).toBe('/api/v1/files/v1')

    const custom = await mountView(doc({ type: 'embed', attrs: { src: 'https://intranet.example/app' } }), allBlocks([embed.configure({ hosts: ['intranet.example'] })]))
    await settle()
    expect(custom.view.dom.querySelector('iframe')!.getAttribute('src')).toBe('https://intranet.example/app')
  })

  it('a pdf embed frames only an allowed host; any other pdf link is a bookmark card (review Important-1)', async () => {
    const editor = await mountView(doc(
      { type: 'embed', attrs: { kind: 'pdf', src: 'https://evil.example/login' } },
      { type: 'embed', attrs: { kind: 'pdf', src: '//evil.example/x.pdf' } },
      { type: 'embed', attrs: { kind: 'pdf', src: '/notes/whatever.pdf' } },
    ))
    await settle()
    expect(editor.view.dom.querySelector('iframe')).toBeNull()
    expect(editor.view.dom.querySelectorAll('a.me-bookmark')).toHaveLength(3)

    const allowed = await mountView(doc({ type: 'embed', attrs: { kind: 'pdf', src: 'https://docs.example/a.pdf' } }), allBlocks([embed.configure({ hosts: ['docs.example'] })]))
    await settle()
    expect(allowed.view.dom.querySelector('iframe')!.getAttribute('src')).toBe('https://docs.example/a.pdf')

    // a pasted .pdf link of another host becomes a bookmark, not a framed embed
    editor.commands.setContent(doc({ type: 'embed' }))
    await settle()
    await submitLink(editor, 'https://evil.example/report.pdf')
    await settle()
    expect(first(editor)).toEqual({ type: 'bookmark', attrs: { url: 'https://evil.example/report.pdf' } })
    expect(editor.view.dom.querySelector('iframe')).toBeNull()
  })

  it('resolve: a page of another host is framed when the app says so, else stays a card; asked once per link', async () => {
    const answers: Record<string, unknown> = {
      'https://pomofocus.io/': { kind: 'iframe', src: 'https://pomofocus.io/', height: null },
      'https://widgets.example/timer': { kind: 'iframe', src: 'https://widgets.example/embed/timer', height: 320 },
      'https://deny.example/': { kind: 'card' },
      'https://evil.example/': { kind: 'iframe', src: 'javascript:alert(1)' },
    }
    const resolve = vi.fn(async (url: string) => (answers[url] ?? null) as never)
    const editor = await mountView(doc(
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://pomofocus.io/' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://widgets.example/timer' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://deny.example/' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://evil.example/' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://www.youtube.com/embed/abc' } },
      { type: 'embed', attrs: { kind: 'pdf', src: 'https://deny.example/a.pdf' } },
    ), allBlocks([embed.configure({ resolve })]))
    await settle()
    const frames = [...editor.view.dom.querySelectorAll('iframe')]
    expect(frames.map(f => [f.getAttribute('src'), f.getAttribute('height')])).toEqual([
      ['https://pomofocus.io/', '400'],
      ['https://widgets.example/embed/timer', '320'],
      ['https://www.youtube.com/embed/abc', '400'],
    ])
    expect(frames.every(f => !f.getAttribute('sandbox')!.includes('allow-top-navigation'))).toBe(true)
    expect([...editor.view.dom.querySelectorAll('a.me-bookmark')].map(a => a.getAttribute('href')))
      .toEqual(['https://deny.example/', 'https://evil.example/', 'https://deny.example/a.pdf'])
    // allowed hosts and PDFs are never asked; each other link once
    expect(resolve.mock.calls.map(c => c[0])).toEqual(['https://pomofocus.io/', 'https://widgets.example/timer', 'https://deny.example/', 'https://evil.example/'])

    // a pasted link of another host stays an embed (the app decides), not a bookmark
    editor.commands.setContent(doc({ type: 'embed' }))
    await settle()
    await submitLink(editor, 'https://pomofocus.io/')
    await settle()
    expect(first(editor)).toEqual({ type: 'embed', attrs: { kind: 'iframe', src: 'https://pomofocus.io/', height: 400 } })
    expect(editor.view.dom.querySelector('iframe')!.getAttribute('src')).toBe('https://pomofocus.io/')
  })

  it('the answer is kept with the block: shown at once next time, nothing asked; a new link is asked again', async () => {
    const resolve = vi.fn(async (url: string) => (url === 'https://widgets.example/timer' ? { kind: 'iframe', src: 'https://widgets.example/embed/timer', height: 320 } : { kind: 'card' }) as never)
    const editor = await mountView(doc(
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://widgets.example/timer' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://deny.example/' } },
    ), allBlocks([embed.configure({ resolve })]))
    await settle()
    const frames = editor.getJSON().content!.filter(n => n.type === 'embed').map(n => n.attrs?.frame)
    expect(frames).toEqual([
      { url: 'https://widgets.example/timer', kind: 'iframe', src: 'https://widgets.example/embed/timer', height: 320 },
      { url: 'https://deny.example/', kind: 'card' },
    ])
    // the same document elsewhere (another device, after a reload): framed at once, not asked
    const again = vi.fn(async () => null)
    const copy = await mountView(editor.getJSON(), allBlocks([embed.configure({ resolve: again })]))
    expect(copy.view.dom.querySelector('iframe')!.getAttribute('src')).toBe('https://widgets.example/embed/timer')
    expect(copy.view.dom.querySelector('iframe')!.getAttribute('height')).toBe('320')
    await settle()
    expect(again).not.toHaveBeenCalled()
    // an answer kept for another link counts for nothing
    copy.commands.setContent(doc({ type: 'embed', attrs: { kind: 'iframe', src: 'https://other.example/', frame: { url: 'https://widgets.example/timer', kind: 'iframe', src: 'https://widgets.example/embed/timer' } } }))
    await settle()
    expect(again).toHaveBeenCalledWith('https://other.example/')
    expect(copy.view.dom.querySelector('iframe')).toBeNull()
  })

  it('a read-only page shows the answer but keeps nothing', async () => {
    let answer!: (value: unknown) => void
    const resolve = vi.fn(() => new Promise(r => (answer = r)) as never)
    const editor = await mountView(doc({ type: 'embed', attrs: { kind: 'iframe', src: 'https://pomofocus.io/' } }), allBlocks([embed.configure({ resolve })]))
    editor.setEditable(false)
    await settle()
    answer({ kind: 'iframe', src: 'https://pomofocus.io/' })
    await settle()
    expect(editor.view.dom.querySelector('iframe')!.getAttribute('src')).toBe('https://pomofocus.io/')
    expect(editor.getJSON().content![0]!.attrs!.frame).toBeNull()
  })

  it('the static renderer frames a kept answer without the app answer, and only for its own link', () => {
    const kept = (src: string, frame: unknown) => ({ type: 'embed', attrs: { kind: 'iframe', src, frame } })
    const html = renderHTML(doc(
      kept('https://widgets.example/timer', { url: 'https://widgets.example/timer', kind: 'iframe', src: 'https://widgets.example/embed/timer', height: 320 }),
      kept('https://moved.example/', { url: 'https://old.example/', kind: 'iframe', src: 'https://old.example/' }),
      kept('https://bad.example/', { url: 'https://bad.example/', kind: 'iframe', src: 'javascript:alert(1)' }),
      kept('https://deny.example/', { url: 'https://deny.example/', kind: 'card' }),
    ))
    expect(html).toContain('src="https://widgets.example/embed/timer" height="320"')
    expect(html.match(/<iframe/g)).toHaveLength(1)
    expect(html).toContain('href="https://moved.example/"')
    expect(html).toContain('href="https://bad.example/"')
  })

  it('a published page renders at once: unanswered embeds are marked cards, framed in place once the app knows them', async () => {
    vi.useFakeTimers()
    try {
      const html = renderHTML(doc(
        { type: 'embed', attrs: { kind: 'iframe', src: 'https://late.example/' } },
        { type: 'embed', attrs: { kind: 'iframe', src: 'https://late.example/', height: 250, width: 300 } },
        { type: 'embed', attrs: { kind: 'iframe', src: 'https://deny.example/' } },
        { type: 'embed', attrs: { kind: 'iframe', src: 'https://never.example/' } },
        { type: 'embed', attrs: { kind: 'iframe', src: 'https://known-card.example/' } },
      ), { blocks: [{ name: 'embed', options: { resolved: { 'https://known-card.example/': { kind: 'card' } } } }] })
      // a card known to be a card is not asked again
      expect(html.match(/data-embed-pending=/g)).toHaveLength(4)
      const root = document.createElement('div')
      root.innerHTML = html
      const known = vi.fn(async (urls: string[]) => (known.mock.calls.length === 1
        ? {}
        : Object.fromEntries(urls.filter(u => u !== 'https://never.example/').map(u => [u, u === 'https://deny.example/' ? { kind: 'card' } : { kind: 'iframe', src: 'https://late.example/embed', height: 320 }]))))
      const stop = upgradeEmbeds(root, known)
      await vi.advanceTimersByTimeAsync(1500)
      expect(root.querySelectorAll('iframe')).toHaveLength(0)
      await vi.advanceTimersByTimeAsync(3500)
      expect(known.mock.calls[1]![0]).toEqual(['https://late.example/', 'https://deny.example/', 'https://never.example/'])
      const frames = [...root.querySelectorAll('iframe')]
      expect(frames.map(f => [f.getAttribute('src'), f.getAttribute('height'), f.getAttribute('sandbox')])).toEqual([
        ['https://late.example/embed', '320', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms'],
        ['https://late.example/embed', '250', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms'],
      ])
      expect((frames[1]!.parentElement as HTMLElement).style.maxWidth).toBe('300px')
      // the card answer and the unknown one stay cards; only the unknown one is still asked
      expect(root.querySelectorAll('a.me-bookmark')).toHaveLength(3)
      await vi.advanceTimersByTimeAsync(10000)
      expect(known.mock.calls[2]![0]).toEqual(['https://never.example/'])
      stop()
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('resolvedFrame keeps only https frames and bounded heights', () => {
    expect(resolvedFrame({ kind: 'iframe', src: 'https://a.example/x', height: 99999 })).toEqual({ src: 'https://a.example/x', height: 2000 })
    expect(resolvedFrame({ kind: 'iframe', src: 'https://a.example/x' })).toEqual({ src: 'https://a.example/x', height: null })
    for (const bad of [{ kind: 'card' }, { kind: 'iframe', src: 'http://a.example/' }, { kind: 'iframe', src: 'https://u:p@a.example/' }, { kind: 'iframe', src: 'javascript:alert(1)' }, null, 'x'])
      expect(resolvedFrame(bad), JSON.stringify(bad)).toBeNull()
  })

  it('the static renderer frames resolved pages by their src; the rest are cards', () => {
    const resolved = {
      'https://pomofocus.io/': { kind: 'iframe', src: 'https://pomofocus.io/' },
      'https://widgets.example/timer': { kind: 'iframe', src: 'https://widgets.example/embed/timer', height: 320 },
      'https://deny.example/': { kind: 'card' },
    }
    const html = renderHTML(doc(
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://pomofocus.io/' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://widgets.example/timer', height: 400 } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://widgets.example/timer', height: 250 } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://deny.example/' } },
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://unknown.example/' } },
    ), { blocks: [{ name: 'embed', options: { resolved } }] })
    expect(html).toContain('src="https://pomofocus.io/" height="400"')
    expect(html).toContain('src="https://widgets.example/embed/timer" height="320"')
    expect(html).toContain('src="https://widgets.example/embed/timer" height="250"')
    expect(html).toContain('href="https://deny.example/"')
    expect(html).toContain('href="https://unknown.example/"')
    expect(html.match(/<iframe/g)).toHaveLength(3)
    expect(html).toContain('loading="lazy" referrerpolicy="strict-origin-when-cross-origin"')
  })

  it('clipboard HTML frames only allowed hosts; others are links (review Minor-1)', () => {
    const html = (node: JSONContent) => mountEditor({ content: doc(node) }).getHTML()
    expect(html(EMBED)).toContain('<iframe')
    for (const node of [
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://unknown.example/x' } },
      { type: 'embed', attrs: { kind: 'pdf', src: 'https://evil.example/a.pdf' } },
      { type: 'embed', attrs: { kind: 'pdf', src: 'javascript:alert(1)' } },
    ]) {
      const out = html(node)
      expect(out, node.attrs.src).not.toContain('<iframe')
      expect(out).not.toContain('javascript:')
    }
    expect(html({ type: 'embed', attrs: { kind: 'iframe', src: 'https://unknown.example/x' } })).toContain('href="https://unknown.example/x"')
    // the link form reads back as the same embed
    const [a, b] = htmlRoundTrip(doc({ type: 'embed', attrs: { kind: 'pdf', src: 'https://evil.example/a.pdf' } }))
    expect(b).toEqual(a)
  })

  it('round-trips through clipboard HTML and Yjs', () => {
    for (const node of [EMBED, { type: 'embed', attrs: { kind: 'video', src: 'https://cdn.example/v.mp4', fileId: 'f1', height: 400 } }]) {
      const [a, b] = htmlRoundTrip(doc(node))
      expect(b).toEqual(a)
      expect(a.content![0]).toEqual(node)
      const [w, r] = yjsRoundTrip(doc(node))
      expect(r).toEqual(w)
      expect(r.content![0]).toEqual(node)
    }
  })
})

describe('breadcrumb', () => {
  it('shows the path the host gives and follows it reactively; opens pages through the host', async () => {
    const path = ref([{ id: 'a', title: 'Home', icon: '🏠', href: '/notes/a' }, { id: 'b', title: 'Projects', href: '/notes/b' }])
    const open = vi.fn()
    const editor = await mountView(null, allBlocks([breadcrumb.configure({ path: () => path.value, open })]))
    editor.storage.meiConfig.items.find(i => i.id === 'breadcrumb')!.insert(editor.chain().focus()).run()
    await settle()
    const nav = () => editor.view.dom.querySelector('[data-type="breadcrumb"]')!
    expect(nav().textContent!.replace(/\s+/g, '')).toBe('🏠Home/Projects')
    path.value = [...path.value, { id: 'c', title: 'Q4', href: '/notes/c' }]
    await nextTick()
    expect(nav().querySelectorAll('.me-breadcrumb-item')).toHaveLength(3)
    nav().querySelector<HTMLAnchorElement>('a')!.click()
    expect(open).toHaveBeenCalledWith('a')
  })

  it('round-trips through clipboard HTML and Yjs', () => {
    const [a, b] = htmlRoundTrip(doc({ type: 'breadcrumb' }))
    expect(b).toEqual(a)
    expect(a.content![0]).toEqual({ type: 'breadcrumb' })
    const [w, r] = yjsRoundTrip(doc({ type: 'breadcrumb' }))
    expect(r).toEqual(w)
  })
})

describe('button', () => {
  const run = (editor: Editor) => editor.view.dom.querySelector<HTMLButtonElement>('.me-button-run')!.click()

  it('insert_blocks runs in the editor: the blocks go below the button, with new ids', async () => {
    const editor = await mountView(doc(BUTTON, p('after')))
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    await settle()
    run(editor)
    await settle()
    expect(plain(editor.getJSON()).content!.map(n => n.type === 'button' ? 'button' : n.content?.[0]?.text)).toEqual(['button', 'Note: ', 'after'])
    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer')
    run(editor)
    await settle()
    const ids = editor.getJSON().content!.map(n => n.attrs?.id).filter(Boolean)
    expect(ids.length).toBe(4)
    expect(new Set(ids).size, 'every inserted block has its own id').toBe(ids.length)
  })

  it('add_row, set_props and open_page go to the host hook; without one they do nothing', async () => {
    const actions = [
      { type: 'add_row', database_id: 'db1', values: [{ prop: 'status', value: 'todo' }] },
      { type: 'set_props', values: [{ prop: 'done', value: true }] },
      { type: 'open_page', page_id: 'p1' },
    ]
    const onAction = vi.fn()
    const hooked = await mountView(doc({ type: 'button', attrs: { label: 'Go', actions } }), allBlocks([button.configure({ onAction })]))
    await settle()
    run(hooked)
    await settle()
    expect(onAction.mock.calls.map(([action]) => action)).toEqual(actions)
    expect(onAction.mock.calls[0]![1].editor).toBe(hooked)
    expect(onAction.mock.calls[0]![1].pos).toBe(0)

    const bare = await mountView(doc({ type: 'button', attrs: { label: 'Go', actions } }))
    await settle()
    const before = bare.getJSON()
    run(bare)
    await settle()
    expect(bare.getJSON()).toEqual(before)
  })

  it('a new button opens its settings: label and an insert_blocks step written as lines', async () => {
    const editor = await mountView(null)
    editor.storage.meiConfig.items.find(i => i.id === 'button')!.insert(editor.chain().focus()).run()
    await settle()
    const label = editor.view.dom.querySelector<HTMLInputElement>('.me-button-settings input')!
    label.value = 'Daily'
    label.dispatchEvent(new Event('input'))
    await settle()
    editor.view.dom.querySelector<HTMLButtonElement>('.me-button-add button')!.click()
    await settle()
    const area = editor.view.dom.querySelector<HTMLTextAreaElement>('.me-button-settings textarea')!
    area.value = 'one\ntwo'
    area.dispatchEvent(new Event('input'))
    await settle()
    expect(first(editor)).toEqual({ type: 'button', attrs: { label: 'Daily', actions: [{ type: 'insert_blocks', blocks: [p('one'), p('two')] }] } })
  })

  it('a step opens the URL schemes the server keeps: http(s), mailto and tel', () => {
    expect(buttonUrl('tel:+84 912 345 678')).toBe('tel:+84 912 345 678')
    expect(buttonUrl(' mailto:lan@x.vn ')).toBe('mailto:lan@x.vn')
    expect(buttonUrl('https://x.y/a')).toBe('https://x.y/a')
    expect(buttonUrl('javascript:alert(1)')).toBeNull()
    expect(buttonUrl('/notes/x')).toBeNull()
    expect(buttonUrl('tel:1\n2')).toBeNull()
    expect(buttonUrl(5)).toBeNull()
  })

  it('only known actions with their fields are kept; round-trips through clipboard HTML and Yjs', () => {
    expect(validButtonActions([{ type: 'run_script' }, { type: 'add_row' }, { type: 'open_url', url: 'https://x.y' }, null, 'x'])).toEqual([{ type: 'open_url', url: 'https://x.y' }])
    // ids are ids, not paths (review Minor-2)
    expect(validButtonActions([
      { type: 'open_page', page_id: '../admin' }, { type: 'open_page', page_id: 'x?y#z' }, { type: 'add_row', database_id: 'a/b' },
      { type: 'open_page', page_id: 'p1' }, { type: 'add_row', database_id: '01a1c4f5-5b0c-7997-b970-495521149d28' },
    ])).toEqual([{ type: 'open_page', page_id: 'p1' }, { type: 'add_row', database_id: '01a1c4f5-5b0c-7997-b970-495521149d28' }])
    const [a, b] = htmlRoundTrip(doc(BUTTON))
    expect(b).toEqual(a)
    expect(a.content![0]).toEqual(BUTTON)
    const [w, r] = yjsRoundTrip(doc(BUTTON))
    expect(r).toEqual(w)
    expect(r.content![0]).toEqual(BUTTON)
  })
})

describe('static renderer', () => {
  it('renders every new block read-only', () => {
    const html = renderHTML(doc(
      TOGGLE_HEADING,
      BOOKMARK,
      EMBED,
      { type: 'embed', attrs: { kind: 'iframe', src: 'https://unknown.example/x' } },
      { type: 'embed', attrs: { kind: 'pdf', src: 'https://cdn.example/report.pdf' } },
      { type: 'breadcrumb' },
      BUTTON,
    ), { blocks: [{ name: 'breadcrumb', options: { path: () => [{ id: 'a', title: 'Home', href: '/p/a' }, { id: 'b', title: '<b>' }] } }] })
    expect(html).toContain('<details class="me-toggle" data-type="toggleHeading" id="plan" data-level="2" open>')
    expect(html).toContain('<a class="me-bookmark" href="https://example.com/a"')
    expect(html).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"')
    expect(html).toContain('src="https://www.youtube.com/embed/abc"')
    expect(html).toContain('href="https://unknown.example/x"')
    expect(html).not.toContain('src="https://unknown.example/x"')
    expect(html).toContain('href="https://cdn.example/report.pdf"')
    expect(html).toContain('<a class="me-breadcrumb-item" href="/p/a">Home</a>')
    expect(html).toContain('&lt;b&gt;')
    expect(html).toContain('<button type="button" class="me-btn me-button-run" disabled>Add notes</button>')
    // hosts from the embed block's options
    expect(renderHTML(doc({ type: 'embed', attrs: { src: 'https://unknown.example/x' } }), { blocks: [{ name: 'embed', options: { hosts: ['unknown.example'] } }] })).toContain('<iframe')
    expect(renderHTML(doc({ type: 'breadcrumb' }))).not.toContain('me-breadcrumb')
  })
})
