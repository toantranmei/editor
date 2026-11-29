import { Node } from '@tiptap/core'
import { blockNodeView } from '../nodeviews/renderer'
import EmbedView from '../nodeviews/EmbedView.vue'
import { safeUrl } from '../safe-url'
import {
  DEFAULT_EMBED_HOSTS, EMBED_KINDS, EMBED_SANDBOX, embedFrameSources, embedHostAllowed, embedKindOf, resolvedFrame, storedResolution, toEmbedUrl,
  type EmbedKind, type EmbedResolution, type StoredEmbed,
} from './embed-url'

export interface EmbedOptions {
  /** Hosts an iframe embed always frames (`host` or `host/path`), without asking `resolve`. */
  hosts: readonly string[]
  /**
   * Asks the app what an embed of another host shows (Notion's rule: an iframe when its publisher offers an embed or
   * lets the page be framed, else a link card), with the block's URL as written. Without it, any other host is a
   * bookmark card. The block shows its card until the answer comes; null (or a failure) keeps the card.
   */
  resolve: ((url: string) => Promise<EmbedResolution | null>) | null
}

export interface EmbedAttrs {
  kind?: EmbedKind
  src?: string | null
  /** The app's file id when `src` is an uploaded file. */
  fileId?: string | null
  /** Width in px (`null`: the full width). */
  width?: number | null
  height?: number | null
  /** What `resolve` answered for `src` (kept with the block; written by the editor). */
  frame?: StoredEmbed | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    embed: {
      setEmbed: (attrs?: EmbedAttrs) => ReturnType
    }
  }
}

export {
  DEFAULT_EMBED_HOSTS, EMBED_SANDBOX, embedFrameSources, embedHostAllowed, embedKindOf, resolvedFrame, storedResolution, toEmbedUrl, type EmbedKind,
  type EmbedResolution, type StoredEmbed,
}

const kindOf = (value: unknown): EmbedKind => (EMBED_KINDS.includes(value as EmbedKind) ? value as EmbedKind : 'iframe')
const size = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

/**
 * Video / audio players, or a sandboxed iframe ({@link EMBED_SANDBOX}) for the allowed hosts
 * (`embed.configure({ hosts })`) and for the pages `resolve` says may be framed; any other is a bookmark card. A PDF
 * is framed only on an allowed host (its frame would run scripts). Documents of the first version (`{ src, height }`)
 * load as `kind: 'iframe'`.
 */
export const Embed = Node.create<EmbedOptions>({
  name: 'embed',
  group: 'block',
  atom: true,
  draggable: true,

  addOptions: () => ({ hosts: DEFAULT_EMBED_HOSTS, resolve: null }),

  addAttributes() {
    return {
      kind: { default: 'iframe', parseHTML: el => kindOf(el.getAttribute('data-kind')), renderHTML: () => ({}) },
      // `a[href]`: the link written for a host that may not be framed (renderHTML)
      src: { default: null, parseHTML: el => el.querySelector('[src]')?.getAttribute('src') || el.querySelector('a[href]')?.getAttribute('href') || null, renderHTML: () => ({}) },
      fileId: {
        default: null,
        parseHTML: el => el.getAttribute('data-file-id') || null,
        renderHTML: attrs => (attrs.fileId ? { 'data-file-id': attrs.fileId } : {}),
      },
      width: {
        default: null,
        parseHTML: el => size(el.getAttribute('data-width')),
        renderHTML: attrs => (attrs.width ? { 'data-width': attrs.width } : {}),
      },
      height: { default: 400, parseHTML: el => size(el.querySelector('[height]')?.getAttribute('height')) ?? 400, renderHTML: () => ({}) },
      // The app's answer for `src` (StoredEmbed), kept in the document only: clipboard HTML never carries it.
      frame: { default: null, parseHTML: () => null, renderHTML: () => ({}) },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="embed"]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    const kind = kindOf(node.attrs.kind)
    const raw = safeUrl(node.attrs.src)
    const outer = { ...HTMLAttributes, 'data-type': 'embed', 'data-kind': kind }
    if (kind === 'video' || kind === 'audio') return raw ? ['div', outer, [kind, { src: raw, controls: 'true' }]] : ['div', outer]
    // Clipboard HTML goes to other editors and mail clients too: an iframe only for the allowed hosts, else a link.
    const src = kind === 'iframe' ? toEmbedUrl(raw ?? '') : raw
    if (src && embedHostAllowed(src, this.options.hosts))
      return ['div', outer, ['iframe', { src, height: node.attrs.height, allowfullscreen: 'true', sandbox: EMBED_SANDBOX }]]
    return raw ? ['div', outer, ['a', { href: raw, rel: 'noopener noreferrer nofollow' }, raw]] : ['div', outer]
  },

  addCommands() {
    return {
      setEmbed: attrs => ({ commands }) => commands.insertContent({ type: this.name, attrs }),
    }
  },

  addNodeView() {
    return blockNodeView(EmbedView)
  },
})
