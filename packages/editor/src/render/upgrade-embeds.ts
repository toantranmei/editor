import { resolvedFrame } from '../extensions/embed-url'
import { embedFrameHtml } from './nodes'

export interface UpgradeEmbedsOptions {
  /** When to ask, in ms after the call, while some embeds are still unanswered. Default: 1.5 s, 5 s, 15 s. */
  delays?: readonly number[]
  /** Frames only these (a page's CSP checks too); default: any plain https frame. */
  allow?: (src: string) => boolean
}

/**
 * Turns the cards of embeds rendered without an answer (`data-embed-pending`, the static renderer's mark) into their
 * frames once the app knows them, in place: a published page renders at once (nothing waits for a third-party site)
 * and asks `known(urls)` a few times, which answers from what the server already resolved (`{ [url]: { kind, src,
 * height? } }`, unknown ones left out). An answer that is a card leaves the card. Returns a function that stops.
 */
export function upgradeEmbeds(root: ParentNode, known: (urls: string[]) => Promise<Record<string, unknown> | null | undefined>, options: UpgradeEmbedsOptions = {}): () => void {
  const delays = options.delays ?? [1500, 5000, 15000]
  let stopped = false
  const timers: Array<ReturnType<typeof setTimeout>> = []
  const pending = () => [...root.querySelectorAll<HTMLElement>('[data-embed-pending]')]
  const ask = async () => {
    const cards = pending()
    if (stopped || !cards.length) return
    const urls = [...new Set(cards.map(card => card.dataset.embedPending!))]
    const answers = await known(urls).catch(() => null)
    if (stopped || !answers) return
    for (const card of cards) {
      const url = card.dataset.embedPending!
      if (!Object.hasOwn(answers, url)) continue
      card.removeAttribute('data-embed-pending')
      const frame = resolvedFrame(answers[url])
      if (!frame || (options.allow && !options.allow(frame.src))) continue
      const height = Number(card.dataset.embedHeight) || frame.height || 400
      const width = Number(card.dataset.embedWidth)
      card.removeAttribute('data-type')
      card.innerHTML = embedFrameHtml(frame.src, height, width > 0 ? ` style="max-width:${width}px"` : '')
    }
  }
  for (const delay of delays) timers.push(setTimeout(() => void ask(), delay))
  return () => {
    stopped = true
    for (const t of timers) clearTimeout(t)
  }
}
