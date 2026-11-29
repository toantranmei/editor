// The list view like Notion's: the title on the left (it takes the room), the properties compact on the right, each
// in its own box that truncates (`.me-db-list-prop`, its text as a tooltip), on one row of the list's height.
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

describe('list view', () => {
  it('shows the title, then each property in a truncating box with its text as tooltip', async () => {
    const init = sampleDatabase(5, { databaseId: 'db1' })
    init.views = init.views.map(v => (v.id === 'v-list' ? { ...v, config: { card: { props: ['notes', 'status'] } } } : v))
    for (const r of init.rows!) r.values.notes = 'A long note that Notion cuts with an ellipsis'
    const source = createMemorySource(init)
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-list', locale: 'en' }) }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    const item = wrapper.find('.me-db-list-item:not(.is-group)')
    expect(item.find('.me-db-list-title').exists()).toBe(true)
    const boxes = item.findAll('.me-db-list-props > .me-db-list-prop')
    expect(boxes.length).toBe(2)
    expect(boxes[0]!.attributes('title')).toBe('A long note that Notion cuts with an ellipsis')
    expect(boxes[0]!.attributes('data-prop-id')).toBe('notes')
  })
})
