import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { createMemorySource, sampleDatabase } from '../src/memory-source'
import type { DbContext } from '../src/context'
import type { RowTemplate } from '../src/types'

const wrappers: VueWrapper[] = []
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount()
  document.body.innerHTML = ''
  localStorage.clear()
})

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await flushPromises()
    await new Promise(r => setTimeout(r, 0))
    await nextTick()
  }
}

/** A database whose source keeps row templates as records (`rowTemplates`), as the app's server-backed one does. */
async function setup(templates: RowTemplate[]) {
  const source = createMemorySource({ ...sampleDatabase(3, { databaseId: 'db1' }), rowTemplates: templates })
  const copyRowBody = vi.fn(async () => {})
  Object.assign(source, { copyRowBody })
  const onOpenRow = vi.fn()
  const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-table', locale: 'en', onOpenRow }) }, { attachTo: document.body })
  wrappers.push(wrapper)
  await settle()
  const db = (wrapper.findComponent(DatabaseView).vm as unknown as { db: DbContext }).db
  return { source, wrapper, db, copyRowBody, onOpenRow }
}

const bug: RowTemplate = { id: 'tpl-bug', name: 'Bug', values: { status: 's-todo', cost: 3, gone: 'x' }, position: 'a1' }
const task: RowTemplate = { id: 'tpl-task', name: 'Task', values: { priority: 'p-high' }, position: 'a0' }

describe('row templates as records (source.rowTemplates)', () => {
  it('lists them by position and makes a row from one: its values and its own page', async () => {
    const { source, wrapper, db, copyRowBody, onOpenRow } = await setup([bug, task])
    expect(db.templates.value.map(t => t.id)).toEqual(['tpl-task', 'tpl-bug'])
    await wrapper.find('[data-tool="new-more"]').trigger('click')
    await settle()
    const names = [...document.body.querySelectorAll('[data-template] .me-menu-title')].map(el => el.textContent)
    expect(names).toEqual(['Task', 'Bug'])
    document.body.querySelector<HTMLButtonElement>('[data-template="tpl-bug"] .me-db-template-name')!.click()
    await settle()
    const id = onOpenRow.mock.calls.at(-1)![0] as string
    const row = source.all().find(r => r.id === id)!
    // cells of computed or unknown properties are left out (the row would be refused)
    expect(row.values.status).toBe('s-todo')
    expect('cost' in row.values || 'gone' in row.values).toBe(false)
    // the template's page is the page with the template's id
    expect(copyRowBody).toHaveBeenCalledWith('tpl-bug', id)
    // the title property's config is not touched
    expect(source.props.value.find(p => p.type === 'title')!.config?.templates).toBeUndefined()
  })

  it('"New" uses the default template; setting another default writes only the templates that changed', async () => {
    const { source, wrapper, db, copyRowBody } = await setup([bug, { ...task, default: true }])
    const id = db.createRow({})
    await settle()
    expect(source.all().find(r => r.id === id)!.values.priority).toBe('p-high')
    expect(copyRowBody).toHaveBeenCalledWith('tpl-task', id)

    await wrapper.find('[data-tool="new-more"]').trigger('click')
    await settle()
    document.body.querySelector<HTMLButtonElement>('[data-template="tpl-bug"] [data-template-set-default]')!.click()
    await settle()
    const upserts = source.log.filter(c => c.method === 'upsertRowTemplate').map(c => c.args[0] as RowTemplate)
    expect(upserts.map(t => [t.id, !!t.default])).toEqual([['tpl-task', false], ['tpl-bug', true]])
    const next = db.createRow({})
    await settle()
    expect(source.all().find(r => r.id === next)!.values.status).toBe('s-todo')
    expect(copyRowBody).toHaveBeenLastCalledWith('tpl-bug', next)
  })

  it('a button\'s or an automation\'s new row uses no template, as Notion\'s "Add page" step', async () => {
    const { source, db, copyRowBody } = await setup([bug, { ...task, default: true }])
    const button = { id: 'btn', name: 'Go', type: 'button' as const, position: 'z9', config: { actions: [
      { id: 'a', type: 'add_row' as const, database_id: 'db1', values: [{ prop: 'name', value: 'Next' }] },
    ] } }
    source.upsertProp(button)
    await settle()
    const before = new Set(source.all().map(r => r.id))
    await db.runButton(button, source.all()[0]!)
    await settle()
    const made = source.all().filter(r => !before.has(r.id))
    expect(made.map(r => r.values.name)).toEqual(['Next'])
    expect(made[0]!.values.priority).toBeUndefined()
    expect(copyRowBody).not.toHaveBeenCalled()
  })

  it('saves a row as a template (its page copied into the template\'s) and deletes one', async () => {
    const { source, db, copyRowBody } = await setup([task])
    const row = source.all()[0]!
    const id = db.saveRowAsTemplate(row.id, 'From row', { status: 's-done' })!
    await settle()
    const saved = source.rowTemplates!.value.find(t => t.id === id)!
    expect(saved).toMatchObject({ name: 'From row', values: { status: 's-done' } })
    expect(saved.position! > task.position!).toBe(true)
    expect(copyRowBody).toHaveBeenCalledWith(row.id, id)
    expect(source.props.value.find(p => p.type === 'title')!.config?.templates).toBeUndefined()

    db.saveTemplates(db.templates.value.filter(t => t.id !== 'tpl-task'))
    expect(source.log.filter(c => c.method === 'deleteRowTemplate').map(c => c.args[0])).toEqual(['tpl-task'])
    expect(source.rowTemplates!.value.map(t => t.id)).toEqual([id])
  })

  it('a template deleted elsewhere while this client still shows it makes the row from what it had', async () => {
    const { source, db, copyRowBody } = await setup([bug])
    const shown = db.templates.value[0]!
    source.rowTemplates!.value = []
    const id = db.createRow({ values: shown.values }, { template: false })
    expect(source.all().find(r => r.id === id)!.values.status).toBe('s-todo')
    expect(copyRowBody).not.toHaveBeenCalled()
  })

  it('a saved template drops cells of properties that are gone (the server would drop them anyway)', async () => {
    const { source, db } = await setup([bug, task])
    db.saveTemplates(db.templates.value.map(t => ({ ...t, default: t.id === 'tpl-bug' })))
    const upserts = source.log.filter(c => c.method === 'upsertRowTemplate').map(c => c.args[0] as RowTemplate)
    const saved = upserts.find(t => t.id === 'tpl-bug')!
    expect(saved.values).toEqual({ status: 's-todo' })
  })

  it('people who may not change the structure cannot change templates', async () => {
    const { source, db } = await setup([task])
    source.canEditStructure.value = false
    await settle()
    expect(db.saveRowAsTemplate(source.all()[0]!.id, 'x', {})).toBeUndefined()
    db.saveTemplates([])
    expect(source.log.some(c => c.method === 'upsertRowTemplate' || c.method === 'deleteRowTemplate')).toBe(false)
  })
})
