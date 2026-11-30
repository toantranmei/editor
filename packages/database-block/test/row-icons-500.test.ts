// Row icons are row data (`Row.icon`, read with the rows): a 500-row table shows them with its first page of rows and
// asks `source.rowPreview` for nothing. Only a card preview that needs the page (gallery `page_cover` /
// `page_content`) still asks it. The numbers printed here are the before / after of fidelity round 4 (item 1).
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

/** Simulated round trip of every read (the snapshot is already local: rows come from the worker, ~instant). */
const LATENCY_MS = 40

async function until(check: () => boolean, limit = 3000) {
  const started = performance.now()
  while (!check()) {
    if (performance.now() - started > limit) throw new Error('timed out')
    await flushPromises()
    await new Promise(r => setTimeout(r, 2))
    await nextTick()
  }
  return performance.now() - started
}

describe('row icons of a 500-row table', () => {
  it('come with the rows: no rowPreview request, shown with the first rows', async () => {
    const init = sampleDatabase(500, { databaseId: 'db1' })
    // Every row has its icon as row data; the page's own (rowPreview) says something else and must not be asked.
    init.rows!.forEach((r, i) => {
      r.icon = i % 2 ? '🚀' : '/api/v1/files/0192f0c0-0000-7000-8000-000000000000'
      r.preview = { icon: '❌' }
    })
    init.latency = LATENCY_MS
    const source = createMemorySource(init)
    const started = performance.now()
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-table', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await until(() => wrapper.findAll('.me-db-row-icon').length > 0)
    const shown = performance.now() - started
    await until(() => true)
    await new Promise(r => setTimeout(r, LATENCY_MS * 3))
    await flushPromises()
    const icons = wrapper.findAll('.me-db-row-icon')
    const previews = source.log.filter(l => l.method === 'rowPreview')
    const reads = source.log.filter(l => l.method !== 'rowPreview').length
    console.info(`[row icons 500] icons on screen ${icons.length}, rowPreview requests ${previews.length} (${previews.reduce((n, l) => n + (l.args[0] as string[]).length, 0)} rows asked), other reads ${reads}, first icons after ${Math.round(shown)} ms`)
    expect(icons.length).toBeGreaterThan(0)
    expect(wrapper.text()).not.toContain('❌')
    expect(previews.length).toBe(0)
  })

  it('a row without an icon of its own shows none: its page is not asked for one', async () => {
    const init = sampleDatabase(3, { databaseId: 'db1' })
    for (const r of init.rows!) {
      r.icon = undefined
      r.preview = { icon: '🚀' }
    }
    const source = createMemorySource(init)
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-list', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await until(() => wrapper.findAll('.me-db-list-row').length === 3)
    await new Promise(r => setTimeout(r, 20))
    await flushPromises()
    expect(wrapper.find('.me-db-row-icon').exists()).toBe(false)
    expect(source.log.some(l => l.method === 'rowPreview')).toBe(false)
  })

  it('a gallery card preview of the page content still reads the page, in one batch', async () => {
    const init = sampleDatabase(3, { databaseId: 'db1' })
    init.views = init.views.map(v => (v.id === 'v-gallery' ? { ...v, config: { ...v.config, cover: 'page_content' } } : v))
    for (const r of init.rows!) r.preview = { text: `Body of ${r.id}` }
    const source = createMemorySource(init)
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-gallery', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await until(() => wrapper.text().includes('Body of r1'))
    const calls = source.log.filter(l => l.method === 'rowPreview')
    expect(calls.length).toBe(1)
  })
})
