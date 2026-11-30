// Relation cells show the related rows' titles, wherever those rows are (`Row.titles`, given by the source with the
// rows), and never an id: Support Desk's lists showed "72a1853c-35a0-83b1-…" for rows of another database. A row the
// source does not know (deleted, or out of the viewer's reach) is left out, as Notion does.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { createMemorySource } from '../src/memory-source'
import { displayText } from '../src/values'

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

describe('relation titles', () => {
  it('a relation to another database shows the titles the source gives; an unknown row is left out', async () => {
    const source = createMemorySource({
      databaseId: 'tickets',
      meta: { title: 'Tickets' },
      props: [
        { id: 'name', name: 'Name', type: 'title', position: 'a0' },
        { id: 'account', name: 'Account', type: 'relation', position: 'a1', config: { database_id: 'accounts' } },
      ],
      views: [{ id: 'v', name: 'Table', type: 'table', position: 'a0', config: {} }],
      rows: [{ id: 'r1', position: 'a0', values: { name: 'Login loop', account: ['acc-1', '72a1853c-35a0-83b1-b9c5-b75000000000', 'acc-2'] } }],
      related: { accounts: [{ id: 'acc-1', title: 'Acme Corp' }, { id: 'acc-2', title: '' }] },
    })
    const page = await source.rows('v', { offset: 0, limit: 10 })
    expect(page.rows[0]!.titles).toEqual({ 'acc-1': 'Acme Corp', 'acc-2': '' })
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'tickets', viewId: 'v', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    const chips = wrapper.findAll('.me-db-relation').map(c => c.text())
    expect(chips).toEqual(['Acme Corp', 'Untitled'])
    expect(wrapper.text()).not.toContain('72a1853c')
  })

  it('the text of a relation names known rows only', () => {
    const prop = { id: 'r', name: 'R', type: 'relation' as const, position: 'a0' }
    const titles: Record<string, string> = { a: 'Alpha' }
    expect(displayText(prop, ['a', 'zzz'], { locale: 'en', rowTitle: id => titles[id] })).toBe('Alpha')
    expect(displayText(prop, ['zzz'], { locale: 'en' })).toBe('')
  })
})
