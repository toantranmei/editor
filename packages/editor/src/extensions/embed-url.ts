/**
 * Hosts an `embed` block may frame, as `host` or `host/path` (path: a prefix of the URL path). A host also covers
 * its subdomains (`youtube.com` → `www.youtube.com`). Anything else is shown as a bookmark card instead.
 * YouTube, Vimeo, Loom, Figma, Google Maps, CodePen, Miro.
 */
export const DEFAULT_EMBED_HOSTS: readonly string[] = [
  'youtube.com', 'youtube-nocookie.com', 'youtu.be',
  'vimeo.com',
  'loom.com',
  'figma.com',
  'google.com/maps', 'maps.google.com',
  'codepen.io',
  'miro.com',
]

/**
 * The iframe sandbox of embeds (editor and static renderer alike): the framed site runs and opens its links in new
 * tabs (which escape the sandbox) and its forms work, but it can never navigate this page (no `allow-top-navigation`).
 */
export const EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms'

/**
 * What the app says an embed shows (e.g. `POST /embeds/resolve`, Notion's Iframely rule): an iframe of `src` (the
 * publisher's embed URL, or the page itself when it may be framed), `height` px high when the provider says so, or a
 * link card.
 */
export type EmbedResolution = { kind: 'iframe', src: string, height?: number | null } | { kind: 'card' }

/**
 * The answer an embed block keeps for its link (its `frame` attribute: the resolution plus the `url` it answers), so a
 * page shows the frame at once, a published page too, without asking anyone: the app asks once, when the block's link
 * is new, and the editor stores the answer with the block.
 */
export type StoredEmbed = EmbedResolution & { url: string }

/** The block's stored answer when it is for its current link (`attrs.src`), else null (asked again). */
export function storedResolution(attrs: { src?: unknown, frame?: unknown } | null | undefined): EmbedResolution | null {
  const f = attrs?.frame as Partial<StoredEmbed> | null | undefined
  if (!f || typeof f !== 'object' || typeof attrs?.src !== 'string' || f.url !== attrs.src) return null
  if (f.kind === 'card') return { kind: 'card' }
  return f.kind === 'iframe' && typeof f.src === 'string' ? { kind: 'iframe', src: f.src, height: typeof f.height === 'number' ? f.height : null } : null
}

/**
 * The frame of a resolution: its `src` when it is a plain `https://` URL (no user info), and its height within 50 to
 * 2000 px; null for a card or anything else.
 */
export function resolvedFrame(resolution: unknown): { src: string, height: number | null } | null {
  if (!resolution || typeof resolution !== 'object') return null
  const r = resolution as { kind?: unknown, src?: unknown, height?: unknown }
  if (r.kind !== 'iframe' || typeof r.src !== 'string') return null
  const url = parse(r.src)
  if (!url || url.protocol !== 'https:' || url.username || url.password) return null
  const h = Number(r.height)
  return { src: url.toString(), height: Number.isFinite(h) && h > 0 ? Math.round(Math.min(2000, Math.max(50, h))) : null }
}

/** What an embed shows: a player for media files, a PDF viewer, or a sandboxed iframe. */
export type EmbedKind = 'video' | 'audio' | 'pdf' | 'iframe'
export const EMBED_KINDS: readonly EmbedKind[] = ['video', 'audio', 'pdf', 'iframe']

const parse = (raw: string): URL | null => {
  try {
    const url = new URL(raw.trim())
    return /^https?:$/.test(url.protocol) ? url : null
  }
  catch {
    return null
  }
}

/** Turns a YouTube / Vimeo / Loom / Figma / CodePen / Miro link into an embeddable URL (others are kept). */
export function toEmbedUrl(raw: string): string | null {
  const url = parse(raw)
  if (!url) return null

  const host = url.hostname.replace(/^www\./, '')
  if (host === 'youtu.be') return `https://www.youtube.com/embed/${url.pathname.slice(1)}`
  if (host.endsWith('youtube.com')) {
    const id = url.searchParams.get('v') ?? url.pathname.match(/\/(?:embed|shorts)\/([^/]+)/)?.[1]
    if (id) return `https://www.youtube.com/embed/${id}`
  }
  if (host === 'vimeo.com') {
    const id = url.pathname.match(/\/(\d+)/)?.[1]
    if (id) return `https://player.vimeo.com/video/${id}`
  }
  if (host === 'loom.com') {
    const id = url.pathname.match(/\/share\/([^/]+)/)?.[1]
    if (id) return `https://www.loom.com/embed/${id}`
  }
  if (host === 'figma.com' && /^\/(?:file|design|proto|board)\//.test(url.pathname))
    return `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url.toString())}`
  if (host === 'codepen.io') {
    const pen = url.pathname.match(/^\/([^/]+)\/pen\/([^/]+)/)
    if (pen) return `https://codepen.io/${pen[1]}/embed/${pen[2]}`
  }
  if (host === 'miro.com') {
    const board = url.pathname.match(/^\/app\/board\/([^/]+)/)?.[1]
    if (board) return `https://miro.com/app/live-embed/${board}/`
  }
  return url.toString()
}

const entryOf = (entry: string) => {
  const clean = entry.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^\*\./, '')
  const slash = clean.indexOf('/')
  return slash === -1 ? { host: clean, path: '' } : { host: clean.slice(0, slash), path: clean.slice(slash).replace(/\/+$/, '') }
}

/** True when `src` is an https URL on one of `hosts` (see {@link DEFAULT_EMBED_HOSTS}). */
export function embedHostAllowed(src: unknown, hosts: readonly string[] = DEFAULT_EMBED_HOSTS): boolean {
  if (typeof src !== 'string') return false
  const url = parse(src)
  if (!url || url.protocol !== 'https:' || url.username || url.password) return false
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  return hosts.some((raw) => {
    const entry = entryOf(raw)
    if (!entry.host || (host !== entry.host && !host.endsWith(`.${entry.host}`))) return false
    return !entry.path || url.pathname === entry.path || url.pathname.startsWith(`${entry.path}/`)
  })
}

/**
 * CSP sources (`frame-src`) for `hosts`: each host and its subdomains over https, with the path prefix when the
 * entry has one (`google.com/maps` → `https://google.com/maps/ https://*.google.com/maps/`).
 */
export function embedFrameSources(hosts: readonly string[] = DEFAULT_EMBED_HOSTS): string[] {
  const out = new Set<string>()
  for (const raw of hosts) {
    const { host, path } = entryOf(raw)
    if (!/^[a-z0-9.-]+$/.test(host) || !/^[a-z0-9/._~-]*$/.test(path)) continue
    const suffix = path ? `${path}/` : ''
    out.add(`https://${host}${suffix}`)
    out.add(`https://*.${host}${suffix}`)
  }
  return [...out]
}

/** Kind of an embed for a pasted link: media files by extension, the rest an iframe. */
export function embedKindOf(src: string): EmbedKind {
  const path = parse(src)?.pathname.toLowerCase() ?? ''
  if (/\.(?:mp4|webm|mov|m4v|ogv)$/.test(path)) return 'video'
  if (/\.(?:mp3|wav|ogg|oga|m4a|aac|flac)$/.test(path)) return 'audio'
  if (path.endsWith('.pdf')) return 'pdf'
  return 'iframe'
}
