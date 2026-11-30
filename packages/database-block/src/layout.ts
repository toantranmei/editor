import type { ViewType } from './types'

/**
 * What an inline database looked like the last time it was shown (`<databaseId>:<viewId>`): its view's layout and its
 * height. While it loads again (the chunk, the source, the views) the block draws a skeleton of that layout at that
 * height, so the page neither jumps nor flashes "Loading…". Kept in `localStorage` (per browser, at most `MAX`
 * entries, the oldest dropped), so a reload or a new tab draws it too; every access is guarded (storage may be off).
 */
export interface Layout { type?: ViewType, height?: number }

const KEY = 'me-db-layout'
const MAX = 300
let cache: Map<string, Layout> | null = null

function load(): Map<string, Layout> {
  if (cache) return cache
  cache = new Map()
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    const list = raw ? JSON.parse(raw) as Array<[string, Layout]> : []
    if (Array.isArray(list)) for (const [k, v] of list) if (typeof k === 'string' && v && typeof v === 'object') cache.set(k, v)
  }
  catch {}
  return cache
}

let timer: ReturnType<typeof setTimeout> | undefined
function save() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify([...load()]))
    }
    catch {}
  }, 500)
}

export const layouts = {
  get(key: string): Layout | undefined {
    return load().get(key)
  },
  /** Merges `layout` into what is known of `key` (a changed entry becomes the newest). */
  set(key: string, layout: Layout) {
    const map = load()
    const next = { ...map.get(key), ...layout }
    const before = map.get(key)
    if (before && before.type === next.type && before.height === next.height) return
    map.delete(key)
    map.set(key, next)
    while (map.size > MAX) map.delete(map.keys().next().value!)
    save()
  },
  /** Forgets everything (tests). */
  clear() {
    cache = new Map()
    try {
      globalThis.localStorage?.removeItem(KEY)
    }
    catch {}
  },
}
