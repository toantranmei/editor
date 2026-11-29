// Board columns like Notion's: every option is a column (empty ones too) in the option order, and a value of the
// database the view's filter leaves out is still a column (empty). "Hide empty groups" hides the groups no row of
// the database is in (`Group.total`), not the ones the filter empties.
import { describe, expect, it } from 'vitest'
import { createMemorySource } from '../src/memory-source'
import { RowStore } from '../src/row-store'
import type { DatabaseSource, Group } from '../src/types'

const flush = () => new Promise(r => setTimeout(r, 0))

function stub(groups: Group[]): DatabaseSource {
  return { groups: async () => groups, rowsInGroup: async () => ({ rows: [], total: 0 }) } as unknown as DatabaseSource
}

describe('board groups', () => {
  it('hide empty keeps groups the filter emptied (total > 0), drops the ones no row has', async () => {
    const store = new RowStore({
      source: stub([
        { key: 'Monday', label: 'Monday', count: 0, total: 4 },
        { key: 'Tuesday', label: 'Tuesday', count: 2, total: 4 },
        { key: 'x', label: 'x', count: 0, total: 0 },
        { key: 'y', label: 'y', count: 0 },
      ]),
      viewId: 'v',
      grouping: { hideEmpty: true },
      throttle: 0,
    })
    await flush()
    expect(store.segments.value.map(s => s.key)).toEqual(['Monday', 'Tuesday'])
    store.destroy()
  })

  it('the memory source gives every option and every value of the database, filtered or not', async () => {
    const source = createMemorySource({
      databaseId: 'db',
      meta: { title: 'Habits' },
      props: [
        { id: 'name', name: 'Name', type: 'title', position: 'a0' },
        { id: 'day', name: 'Day', type: 'text', position: 'a1' },
        { id: 'st', name: 'Status', type: 'select', position: 'a2', config: { options: [{ id: 'o1', name: 'Todo', color: 'gray' }, { id: 'o2', name: 'Done', color: 'green' }] } },
      ],
      views: [
        { id: 'v', name: 'Board', type: 'board', position: 'a0', config: { group_by: { prop: 'day' }, filter: { and: [{ prop: 'name', op: 'equals', value: 'b' }] } } },
        { id: 'w', name: 'By status', type: 'board', position: 'a1', config: { group_by: { prop: 'st' } } },
      ],
      rows: [
        { id: 'r1', position: 'a0', values: { name: 'a', day: 'Monday', st: 'o2' } },
        { id: 'r2', position: 'a1', values: { name: 'b', day: 'Tuesday' } },
      ],
    })
    const byDay = await source.groups('v')
    expect(byDay.map(g => [g.key, g.count, g.total])).toEqual(expect.arrayContaining([['Monday', 0, 1], ['Tuesday', 1, 1]]))
    const byStatus = await source.groups('w')
    expect(byStatus.filter(g => g.key !== null).map(g => [g.key, g.count])).toEqual([['o1', 0], ['o2', 1]])
  })
})
