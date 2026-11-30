// Inline gallery, list and board lie in the page flow like Notion's (Support Desk's "Dashboard" gallery in a column
// had a scroll box of its own): no max-height of their own, `load_limit` items (default 50) then "Load more". Gallery
// and board cards keep their title: it never shrinks to nothing under many properties (Company Home's "Onboarding
// Board" cards showed only their properties) and it wraps like Notion's; a gallery card is as tall as it needs.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { createMemorySource, sampleDatabase } from '../src/memory-source'

vi.mock('@toantranmei/chart-block', () => ({ DatabaseChart: defineComponent({ render: () => h('div', { class: 'stub-chart' }) }) }))

const wrappers: VueWrapper[] = []
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount()
  document.body.innerHTML = ''
})
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await flushPromises()
    await new Promise(r => setTimeout(r, 0))
    await nextTick()
  }
}

async function open(viewId: string, rows: number, extra: Record<string, unknown> = {}, full = false) {
  const init = sampleDatabase(rows, { databaseId: 'db1' })
  init.views = init.views.map(v => (v.id === viewId ? { ...v, config: { ...v.config, ...extra } } : v))
  const source = createMemorySource(init)
  const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId, locale: 'en', full }) }, { attachTo: document.body })
  wrappers.push(wrapper)
  await settle()
  return wrapper
}

describe('inline views in the page flow', () => {
  it('an inline gallery has no scroll box and shows 50 cards, then "Load more" for the rest', async () => {
    const wrapper = await open('v-gallery', 60)
    expect(wrapper.find('.me-db-gallery').classes()).toContain('is-flow')
    const more = wrapper.find('[data-load-more]')
    expect(more.exists()).toBe(true)
    expect(more.text()).toContain('(10)')
    await more.trigger('click')
    await settle()
    expect(wrapper.find('[data-load-more]').exists()).toBe(false)
  })

  it('a gallery card has no fixed height: its line is measured, the estimate is only its minimum', async () => {
    const wrapper = await open('v-gallery', 3)
    const card = wrapper.find('.me-db-gallery .me-db-card[data-row-id]')
    expect(card.exists()).toBe(true)
    expect(card.attributes('style') ?? '').not.toMatch(/height/)
    const line = wrapper.find('.me-db-gallery-line')
    expect(line.attributes('data-index')).toBe('0')
    expect(line.attributes('style')).toMatch(/--me-db-card-min: \d+px/)
  })

  it('a full-page gallery keeps its scroll area and shows every card', async () => {
    const wrapper = await open('v-gallery', 60, {}, true)
    expect(wrapper.find('.me-db-gallery').classes()).not.toContain('is-flow')
    expect(wrapper.find('[data-load-more]').exists()).toBe(false)
  })

  it('load_limit 0 keeps the old scroll box', async () => {
    const wrapper = await open('v-gallery', 60, { load_limit: 0 })
    expect(wrapper.find('.me-db-gallery').classes()).not.toContain('is-flow')
  })

  it('an inline list lies in the flow with its load limit; "New page" comes back once everything shows', async () => {
    const wrapper = await open('v-list', 30, { load_limit: 25 })
    expect(wrapper.find('.me-db-list').classes()).toContain('is-flow')
    expect(wrapper.find('[data-load-more]').text()).toContain('(5)')
    expect(wrapper.find('[data-new-row]').exists()).toBe(false)
    await wrapper.find('[data-load-more]').trigger('click')
    await settle()
    expect(wrapper.find('[data-load-more]').exists()).toBe(false)
    expect(wrapper.find('[data-new-row]').exists()).toBe(true)
  })

  it('an inline board has no vertical scroll box (it still scrolls sideways)', async () => {
    const inline = await open('v-board', 5)
    expect(inline.find('.me-db-board').classes()).toContain('is-flow')
    const full = await open('v-board', 5, {}, true)
    expect(full.find('.me-db-board').classes()).not.toContain('is-flow')
  })
})

describe('card layout rules', () => {
  // jsdom has no layout: the rules are pinned.
  const css = readFileSync(resolve(__dirname, '../src/styles/database.css'), 'utf8')
  const rule = (selector: string) => {
    const at = css.indexOf(`  ${selector} {`)
    expect(at, selector).toBeGreaterThan(-1)
    return css.slice(at, css.indexOf('}', at))
  }
  it('the card title never shrinks and wraps', () => {
    const title = rule('.me-db-card-title')
    expect(title).toContain('flex: none')
    expect(title).toContain('white-space: normal')
    expect(title).not.toContain('overflow: hidden')
  })
  it('flow views lose the max-height; a gallery line stretches its cards', () => {
    expect(rule('.me-db-scroll.is-flow')).toContain('max-height: none')
    expect(rule('.me-db-gallery-line')).toContain('align-items: stretch')
    expect(rule('.me-db-gallery-line > .me-db-card')).toContain('min-height: var(--me-db-card-min')
  })
})
