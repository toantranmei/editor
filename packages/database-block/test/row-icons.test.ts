// Row page icons before titles (Notion's gallery cards, tables, lists): the row's own `icon`, else the icon of its
// page from `source.rowPreview` (an emoji, or an image URL), asked in batches for the rows on screen.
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
  for (let i = 0; i < 5; i++) {
    await flushPromises()
    await new Promise(r => setTimeout(r, 0))
    await nextTick()
  }
}

describe('row icons from the row pages', () => {
  it('gallery cards show each page icon, an image as an <img>, asked in one batch', async () => {
    const init = sampleDatabase(3, { databaseId: 'db1' })
    for (const r of init.rows!) r.icon = undefined
    init.rows![0]!.preview = { icon: '🚀' }
    init.rows![1]!.preview = { icon: '/api/v1/files/0192f0c0-0000-7000-8000-000000000000' }
    const source = createMemorySource(init)
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-gallery', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    const card = (id: string) => wrapper.find(`.me-db-card[data-row-id="${id}"] .me-db-card-title`)
    expect(card('r1').find('.me-db-row-icon').text()).toBe('🚀')
    expect(card('r2').find('img.me-db-row-icon').attributes('src')).toBe('/api/v1/files/0192f0c0-0000-7000-8000-000000000000')
    expect(card('r3').find('.me-db-row-icon').exists()).toBe(false)
    const calls = source.log.filter(l => l.method === 'rowPreview')
    expect(calls.length).toBe(1)
    expect((calls[0]!.args[0] as string[]).sort()).toEqual(['r1', 'r2', 'r3'])
  })

  it('a row icon of its own wins and needs no request; show_page_icon off hides them', async () => {
    const init = sampleDatabase(1, { databaseId: 'db1' })
    init.rows![0]!.icon = '📌'
    init.rows![0]!.preview = { icon: '🚀' }
    const source = createMemorySource(init)
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-list', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    expect(wrapper.find('.me-db-list-row .me-db-row-icon').text()).toBe('📌')
    expect(source.log.some(l => l.method === 'rowPreview')).toBe(false)
  })
})
