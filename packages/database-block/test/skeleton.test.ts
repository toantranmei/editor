// A loading database is drawn as the layout it had last time, at its last height (layout.ts, kept across reloads),
// not as "Untitled database" + "Loading…": Support Desk's six linked views flashed both before their data came.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { layouts } from '../src/layout'
import { createMemorySource, sampleDatabase } from '../src/memory-source'

vi.mock('@toantranmei/chart-block', () => ({ DatabaseChart: defineComponent({ render: () => h('div', { class: 'stub-chart' }) }) }))

const wrappers: VueWrapper[] = []
beforeEach(() => layouts.clear())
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

describe('loading skeleton', () => {
  it('a database whose views are not here yet shows its last layout as a skeleton, with its known title', async () => {
    layouts.set('db1:v-board', { type: 'board', height: 333 })
    const source = createMemorySource({ databaseId: 'db1', meta: { title: 'Work Queues' }, props: [{ id: 'name', name: 'Name', type: 'title', position: 'a0' }], views: [] })
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-board', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    const skeleton = wrapper.find('[data-skeleton]')
    expect(skeleton.attributes('data-skeleton')).toBe('board')
    expect(skeleton.attributes('aria-busy')).toBe('true')
    expect(skeleton.findAll('.me-db-loading-column').length).toBe(3)
    // The text is for screen readers only; the title is the database's.
    expect(skeleton.find('.me-db-sr-only').text()).toBe('Loading…')
    expect((wrapper.find('[data-db-title]').element as HTMLInputElement).value).toBe('Work Queues')
  })

  it('an unknown database draws a table skeleton', async () => {
    const source = createMemorySource({ databaseId: 'db2', meta: { title: 'X' }, props: [], views: [] })
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db2', viewId: null, locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    expect(wrapper.find('[data-skeleton]').attributes('data-skeleton')).toBe('table')
  })

  it('a shown view remembers its layout for next time (inline only)', async () => {
    const source = createMemorySource(sampleDatabase(3, { databaseId: 'db1' }))
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-gallery', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    expect(layouts.get('db1:v-gallery')?.type).toBe('gallery')
    const full = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-list', locale: 'en', full: true }) }, { attachTo: document.body })
    wrappers.push(full)
    await settle()
    expect(layouts.get('db1:v-list')).toBeUndefined()
  })

  it('layouts survive a reload (localStorage) and keep at most 300 entries', async () => {
    layouts.set('a:b', { type: 'list', height: 120 })
    await new Promise(r => setTimeout(r, 600))
    expect(JSON.parse(localStorage.getItem('me-db-layout')!)).toEqual([['a:b', { type: 'list', height: 120 }]])
    for (let i = 0; i < 320; i++) layouts.set(`k${i}`, { height: i })
    expect(layouts.get('a:b')).toBeUndefined()
    expect(layouts.get('k319')?.height).toBe(319)
  })
})
