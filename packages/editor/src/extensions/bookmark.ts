import { type Editor, Node } from '@tiptap/core'
import { blockNodeView } from '../nodeviews/renderer'
import BookmarkView from '../nodeviews/BookmarkView.vue'
import { safeUrl } from '../safe-url'

/** What a link preview gives for a bookmark card (all optional). */
export interface LinkMeta { title?: string | null, description?: string | null, image?: string | null, favicon?: string | null }

export interface BookmarkOptions {
  /**
   * Reads a page's title, description, image and favicon (e.g. from the app's `GET /og?url=`). Without it a
   * bookmark shows its URL only. Aborted (and the card left as the URL) after `timeout` ms.
   */
  fetchMeta: ((url: string, signal: AbortSignal) => Promise<LinkMeta | null>) | null
  /** Most milliseconds a preview may take (default 5000); the editor never waits for it. */
  timeout: number
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    bookmark: {
      /** Inserts a bookmark (an empty one asks for its link). */
      setBookmark: (attrs?: { url?: string | null } & LinkMeta) => ReturnType
    }
  }
}

/** The URL when it is an absolute http(s) link, else null. */
export function bookmarkUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!/^https?:\/\//i.test(value)) return null
  try {
    return safeUrl(new URL(value).toString())
  }
  catch {
    return null
  }
}

const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null)

/**
 * Fetches the preview of `url` with the bookmark extension's `fetchMeta` and fills in every bookmark of the
 * document that points at it and has no title yet. Never throws; gives up after the `timeout`.
 */
export async function loadBookmarkMeta(editor: Editor, url: string): Promise<void> {
  const options = editor.extensionManager.extensions.find(e => e.name === 'bookmark')?.options as BookmarkOptions | undefined
  if (!options?.fetchMeta) return
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve(null)
    }, options.timeout)
  })
  let meta: LinkMeta | null = null
  try {
    meta = await Promise.race([options.fetchMeta(url, controller.signal).catch(() => null), timeout])
  }
  finally {
    clearTimeout(timer)
  }
  if (!meta || editor.isDestroyed) return
  const attrs = {
    title: text(meta.title, 300),
    description: text(meta.description, 1000),
    image: safeUrl(text(meta.image, 2048), 'none'),
    favicon: safeUrl(text(meta.favicon, 2048), 'none'),
  }
  if (!attrs.title && !attrs.description && !attrs.image && !attrs.favicon) return
  const { tr } = editor.state
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'bookmark' && node.attrs.url === url && !node.attrs.title) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs })
  })
  if (tr.docChanged) editor.view.dispatch(tr)
}

/** A link shown as a card (title, description, image, favicon), Notion's web bookmark. */
export const Bookmark = Node.create<BookmarkOptions>({
  name: 'bookmark',
  group: 'block',
  atom: true,
  draggable: true,

  addOptions: () => ({ fetchMeta: null, timeout: 5000 }),

  addAttributes() {
    const data = (name: string) => ({
      default: null,
      parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) || null,
      renderHTML: (attrs: Record<string, unknown>) => (attrs[name] ? { [`data-${name}`]: attrs[name] } : {}),
    })
    return {
      url: {
        default: null,
        parseHTML: el => bookmarkUrl(el.querySelector('a')?.getAttribute('href')),
        renderHTML: () => ({}),
      },
      title: data('title'),
      description: data('description'),
      image: data('image'),
      favicon: data('favicon'),
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="bookmark"]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    const url = bookmarkUrl(node.attrs.url)
    return ['div', { ...HTMLAttributes, 'data-type': 'bookmark' }, ['a', { href: url ?? '', rel: 'noopener noreferrer nofollow' }, node.attrs.title || url || '']]
  },

  addCommands() {
    return {
      setBookmark: attrs => ({ commands }) => commands.insertContent({ type: this.name, attrs }),
    }
  },

  addNodeView() {
    return blockNodeView(BookmarkView)
  },
})
