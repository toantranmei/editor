import { Node } from '@tiptap/core'
import { blockNodeView } from '../nodeviews/renderer'
import EmbedView from '../nodeviews/EmbedView.vue'
import { safeUrl } from '../safe-url'
import {
  DEFAULT_EMBED_HOSTS, EMBED_KINDS, EMBED_SANDBOX, embedFrameSources, embedHostAllowed, embedKindOf, toEmbedUrl,
  type EmbedKind,
} from './embed-url'

export interface EmbedOptions {
  /** Hosts an iframe embed may show (`host` or `host/path`); others show as a bookmark card. */
  hosts: readonly string[]
}

export interface EmbedAttrs {
  kind?: EmbedKind
  src?: string | null
  /** The app's file id when `src` is an uploaded file. */
  fileId?: string | null
  /** Width in px (`null`: the full width). */
  width?: number | null
  height?: number | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    embed: {
      setEmbed: (attrs?: EmbedAttrs) => ReturnType
    }
  }
}

export { DEFAULT_EMBED_HOSTS, EMBED_SANDBOX, embedFrameSources, embedHostAllowed, embedKindOf, toEmbedUrl, type EmbedKind }

const kindOf = (value: unknown): EmbedKind => (EMBED_KINDS.includes(value as EmbedKind) ? value as EmbedKind : 'iframe')
const size = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

/**
 * Video / audio players, or a sandboxed iframe (`allow-scripts allow-same-origin allow-popups`) for the allowed hosts
 * (`embed.configure({ hosts })`), PDFs included: a PDF of any other host (or of this site) is a bookmark card, since
 * its frame would run scripts. Documents of the first version (`{ src, height }`) load as `kind: 'iframe'`.
 */
export const Embed = Node.create<EmbedOptions>({
  name: 'embed',
  group: 'block',
  atom: true,
  draggable: true,

  addOptions: () => ({ hosts: DEFAULT_EMBED_HOSTS }),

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
