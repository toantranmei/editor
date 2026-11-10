import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { FORMULA_FUNCTIONS, FORMULA_GROUPS } from '../src/formula-catalog'
import { createMemorySource, sampleDatabase, type MemorySource } from '../src/memory-source'
import { messages } from '../src/messages'
import type { FormulaCellError } from '../src/types'

// The real chart needs a canvas.
vi.mock('@toantranmei/chart-block', () => ({ DatabaseChart: defineComponent({ render: () => h('div', { class: 'stub-chart' }) }) }))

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
const popover = () => document.body.querySelector<HTMLElement>('.me-db-popover:last-of-type')!

function view(source: MemorySource, locale: 'vi' | 'en' | 'zh' = 'en') {
  const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db1', viewId: 'v-table', locale }) }, { attachTo: document.body })
  wrappers.push(wrapper)
  return wrapper
}

/** Column menu → "Edit property" (the property moved to the first columns so it is rendered). */
async function editProperty(wrapper: VueWrapper, source: MemorySource, id: string) {
  const v = source.views.value.find(x => x.id === 'v-table')!
  const visible = v.config.visible ?? source.props.value.map(p => p.id)
  source.upsertView({ ...v, config: { ...v.config, visible: [visible[0]!, id, ...visible.slice(1).filter(x => x !== id)] } })
  await settle()
  await wrapper.find(`.me-db-th[data-col-id="${id}"]`).trigger('click')
  await settle()
  popover().querySelector<HTMLElement>('[data-action="edit-property"]')!.click()
  await settle()
  // The formula check runs 250 ms after the last change.
  await new Promise(r => setTimeout(r, 300))
  await settle()
}

/** The functions of notes-core (crates/notes-core/src/formula: mod.rs and fns/*.rs, tasks 4a–4d). */
const NOTES_CORE_FUNCTIONS = [
  'if', 'ifs', 'empty', 'length', 'format', 'toNumber', 'id', 'let', 'lets',
  'concat', 'contains', 'test', 'match', 'replace', 'replaceAll', 'slice', 'substring', 'upper', 'lower', 'trim',
  'repeat', 'padStart', 'padEnd', 'split', 'join', 'link', 'style', 'unstyle', 'formatNumber',
  'round', 'floor', 'ceil', 'abs', 'sqrt', 'cbrt', 'sign', 'exp', 'ln', 'log10', 'log2', 'pow', 'mod', 'add',
  'subtract', 'multiply', 'divide', 'min', 'max', 'sum', 'mean', 'median', 'pi', 'e',
  'now', 'today', 'parseDate', 'fromTimestamp', 'timestamp', 'dateAdd', 'dateSubtract', 'dateBetween', 'dateRange',
  'dateStart', 'dateEnd', 'formatDate', 'year', 'month', 'date', 'day', 'weekday', 'hour', 'minute', 'week',
  'at', 'first', 'last', 'sort', 'reverse', 'unique', 'flat', 'includes', 'find', 'findIndex', 'filter', 'some',
  'every', 'map', 'count', 'splice',
  'and', 'or', 'not', 'equal', 'unequal',
  'name', 'email',
]

describe('formula errors', () => {
  it('a formula that does not compile shows its error and where it is in the cell', async () => {
    const source = createMemorySource(sampleDatabase(3, { databaseId: 'db1' }))
    const errors = ref<Record<string, FormulaCellError>>({ cost: { message: 'Unknown function \'nosuch\'', start: 6, end: 12, code: 'unknown_function' } })
    source.formulaErrors = errors
    const v = source.views.value.find(x => x.id === 'v-table')!
    source.upsertView({ ...v, config: { ...v.config, visible: ['title', 'cost'] } })
    const wrapper = view(source)
    await settle()
    const cells = [...document.querySelectorAll<HTMLElement>('.me-db-td [data-formula-error]')]
    expect(cells.length).toBe(3)
    expect(cells.length).toBeGreaterThan(0)
    expect(cells[0]!.textContent).toContain('Unknown function \'nosuch\'')
    expect(cells[0]!.textContent).toContain('6–12')
    expect(cells[0]!.getAttribute('title')).toContain('Unknown function')
    // Fixed (the host says so): the value shows again.
    errors.value = {}
    await settle()
    expect(document.querySelector('.me-db-td [data-formula-error]')).toBeNull()
    expect(document.querySelectorAll('.me-db-td').length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it('the formula editor highlights the part of the expression the error is about', async () => {
    const init = sampleDatabase(3, { databaseId: 'db1' })
    const source = createMemorySource(init)
    source.validateFormula = () => ({ ok: false, error: 'Unknown function \'nosuch\'', position: 6, end: 12, code: 'unknown_function' })
    const wrapper = view(source)
    await settle()
    await editProperty(wrapper, source, 'cost')
    const expression = popover().querySelector<HTMLTextAreaElement>('.me-db-formula')!.value
    const mark = popover().querySelector<HTMLElement>('[data-formula-error-span]')
    expect(mark).not.toBeNull()
    expect(mark!.textContent).toBe(expression.slice(6, 12))
    expect(popover().querySelector('[role="alert"]')!.textContent).toContain('6–12')
    wrapper.unmount()
  })
})

describe('formula catalog', () => {
  it('lists every notes-core function once, with a signature and an example', () => {
    const names = FORMULA_FUNCTIONS.filter(f => f.group !== 'syntax').map(f => f.name)
    expect(new Set(names).size).toBe(names.length)
    expect([...names].sort()).toEqual([...NOTES_CORE_FUNCTIONS].sort())
    for (const f of FORMULA_FUNCTIONS) {
      expect(f.sig.length, f.name).toBeGreaterThan(0)
      expect(f.example.length, f.name).toBeGreaterThan(0)
      expect(f.sig.includes('\n'), f.name).toBe(false)
      expect(FORMULA_GROUPS).toContain(f.group)
    }
    // The syntax: ternary, list literals, lambda variables.
    expect(FORMULA_FUNCTIONS.filter(f => f.group === 'syntax').map(f => f.name)).toEqual(expect.arrayContaining(['? :', '[ ]', 'current', 'index']))
    // Every group is named in each language.
    for (const locale of ['vi', 'en', 'zh'] as const) {
      for (const group of FORMULA_GROUPS) expect(messages[locale].formulaGroups[group], `${locale} ${group}`).toBeTruthy()
    }
  })

  it('shows the new functions in the editor, and suggests the ones the word at the cursor starts', async () => {
    const source = createMemorySource(sampleDatabase(3, { databaseId: 'db1' }))
    const wrapper = view(source, 'vi')
    await settle()
    await editProperty(wrapper, source, 'cost')
    for (const name of ['parseDate', 'weekday', 'formatDate', 'filter', 'name', 'style']) {
      expect(popover().querySelector(`[data-insert-fn="${name}"]`), name).not.toBeNull()
    }
    const area = popover().querySelector<HTMLTextAreaElement>('.me-db-formula')!
    area.value = 'prop("Due").week'
    area.setSelectionRange(area.value.length, area.value.length)
    area.dispatchEvent(new Event('input'))
    await settle()
    const suggested = [...popover().querySelectorAll<HTMLElement>('[data-suggest-fn]')].map(el => el.dataset.suggestFn)
    expect(suggested).toEqual(expect.arrayContaining(['week', 'weekday']))
    popover().querySelector<HTMLElement>('[data-suggest-fn="weekday"]')!.click()
    await settle()
    expect(popover().querySelector<HTMLTextAreaElement>('.me-db-formula')!.value).toBe('prop("Due").weekday()')
    wrapper.unmount()
  })
})

describe('older formulas with plain-text replace patterns', () => {
  it('say so, and "Use regex" clears the flag', async () => {
    const init = sampleDatabase(3, { databaseId: 'db1' })
    const props = init.props.map(p => (p.id === 'cost' ? { ...p, config: { ...p.config, replace_literal: true } } : p))
    const source = createMemorySource({ ...init, props })
    const wrapper = view(source)
    await settle()
    await editProperty(wrapper, source, 'cost')
    const note = popover().querySelector<HTMLElement>('[data-formula-legacy]')
    expect(note).not.toBeNull()
    expect(note!.textContent).toContain(messages.en.formulaLegacyReplace)
    popover().querySelector<HTMLElement>('[data-action="formula-use-regex"]')!.click()
    await new Promise(r => setTimeout(r, 400))
    await settle()
    // `false`, not removed: a host keeps a flag that a write leaves out.
    expect(source.props.value.find(p => p.id === 'cost')!.config!.replace_literal).toBe(false)
    expect(popover().querySelector('[data-formula-legacy]')).toBeNull()
    wrapper.unmount()
  })

  it('a formula without the flag has no note', async () => {
    const source = createMemorySource(sampleDatabase(3, { databaseId: 'db1' }))
    const wrapper = view(source)
    await settle()
    await editProperty(wrapper, source, 'cost')
    expect(popover().querySelector('[data-formula-legacy]')).toBeNull()
    wrapper.unmount()
  })
})

describe('formula editor, review round 1', () => {
  it('an error in another formula it reads names that formula, without marking this expression', async () => {
    const source = createMemorySource(sampleDatabase(3, { databaseId: 'db1' }))
    const other = source.props.value.find(p => p.type === 'number')!
    source.validateFormula = () => ({ ok: false, error: 'Unknown function \'nosuch\'', position: 6, end: 12, code: 'unknown_function', propId: other.id })
    const wrapper = view(source)
    await settle()
    await editProperty(wrapper, source, 'cost')
    expect(popover().querySelector('[data-formula-error-span]')).toBeNull()
    expect(popover().querySelector('[role="alert"]')!.textContent).toContain(`in “${other.name}”`)
    expect(popover().querySelector('[role="alert"]')!.textContent).not.toContain('6–12')
    wrapper.unmount()
  })

  it('suggests for words with Vietnamese letters, and never inside a text literal', async () => {
    const source = createMemorySource(sampleDatabase(3, { databaseId: 'db1' }))
    const wrapper = view(source)
    await settle()
    await editProperty(wrapper, source, 'cost')
    const type = async (text: string) => {
      const area = popover().querySelector<HTMLTextAreaElement>('.me-db-formula')!
      area.value = text
      area.setSelectionRange(text.length, text.length)
      area.dispatchEvent(new Event('input'))
      await settle()
      return [...popover().querySelectorAll<HTMLElement>('[data-suggest-fn]')].map(el => el.dataset.suggestFn)
    }
    // `việc` is one word (no `c…` functions for its last letter).
    expect(await type('let(việc')).toEqual([])
    expect(await type('prop("da')).toEqual([])
    expect(await type('prop("a \\" b") + da')).toEqual(expect.arrayContaining(['dateAdd']))
    wrapper.unmount()
  })
})
