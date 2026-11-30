import { Node, mergeAttributes } from '@tiptap/core'
import { columnTracks } from './column-tracks'

export { columnTracks }

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    columns: {
      setColumns: (count: number) => ReturnType
    }
  }
}

export const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,

  addAttributes() {
    return {
      /** Share of the row's width (Notion's `width_ratio`); null: an equal share. */
      widthRatio: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const v = Number.parseFloat(el.getAttribute('data-width-ratio') ?? '')
          return Number.isFinite(v) && v > 0 ? v : null
        },
        renderHTML: (attrs: Record<string, any>) => (typeof attrs.widthRatio === 'number' ? { 'data-width-ratio': String(attrs.widthRatio) } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'column', class: 'me-column' }), 0]
  },
})

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,5}',
  isolating: true,
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    const ratios: unknown[] = []
    node.forEach(child => ratios.push(child.attrs.widthRatio))
    const tracks = columnTracks(ratios)
    return ['div', mergeAttributes(HTMLAttributes, {
      'data-type': 'columns',
      class: 'me-columns',
      style: `--cols:${node.childCount}${tracks ? `;--me-cols-template:${tracks}` : ''}`,
    }), 0]
  },

  addCommands() {
    return {
      setColumns: count => ({ commands }) => commands.insertContent({
        type: this.name,
        content: Array.from({ length: count }, () => ({
          type: 'column',
          content: [{ type: 'paragraph' }],
        })),
      }),
    }
  },
})
