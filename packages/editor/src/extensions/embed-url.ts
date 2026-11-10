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

/** The iframe sandbox of embeds (editor and static renderer alike). */
export const EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-popups'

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
