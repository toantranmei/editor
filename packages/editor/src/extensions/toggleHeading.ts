import { findParentNode } from '@tiptap/core'
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details'
import { toggleNodeView } from './toggle'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    toggleHeading: {
      /** Wraps the selected blocks into a toggle heading (`level` 1–3), or sets the level of the one around it. */
      setToggleHeading: (level: number) => ReturnType
      /** Turns the toggle heading around the selection back into a paragraph followed by its content. */
      unsetToggleHeading: () => ReturnType
    }
  }
}

const clampLevel = (value: unknown) => Math.min(3, Math.max(1, Math.round(Number(value)) || 1))

/**
 * Notion's toggle heading: a heading (`level` 1–3) whose content folds under it (`open`). Same structure as a
 * toggle (`detailsSummary` + `detailsContent`).
 */
export const ToggleHeading = Details.extend({
  name: 'toggleHeading',

  addAttributes() {
    return {
      ...this.parent?.(),
      level: {
        default: 1,
        parseHTML: el => clampLevel(el.getAttribute('data-level')),
        renderHTML: attrs => ({ 'data-level': clampLevel(attrs.level) }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'details[data-type="toggleHeading"]', priority: 60 }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['details', { ...this.options.HTMLAttributes, ...HTMLAttributes, 'data-type': this.name }, 0]
  },

  addCommands() {
    return {
      setToggleHeading: level => ({ state, chain }) => {
        const around = findParentNode(node => node.type === this.type)(state.selection)
        if (around) {
          return chain().command(({ tr }) => {
            tr.setNodeMarkup(around.pos, undefined, { ...around.node.attrs, level: clampLevel(level) })
            return true
          }).run()
        }
        const { $from, $to } = state.selection
        const range = $from.blockRange($to)
        if (!range) return false
        const slice = state.doc.slice(range.start, range.end)
        if (!state.schema.nodes.detailsContent!.contentMatch.matchFragment(slice.content)) return false
        const content = slice.toJSON()?.content ?? []
        return chain().insertContentAt({ from: range.start, to: range.end }, {
          type: this.name,
          attrs: { level: clampLevel(level) },
          content: [{ type: 'detailsSummary' }, { type: 'detailsContent', content }],
        }).setTextSelection(range.start + 2).run()
      },
      unsetToggleHeading: () => ({ state, chain }) => {
        const found = findParentNode(node => node.type === this.type)(state.selection)
        if (!found) return false
        const [summary, body] = [found.node.child(0), found.node.child(1)]
        const paragraph = state.schema.nodes.paragraph!.create(null, summary.content).toJSON()
        return chain()
          .insertContentAt({ from: found.pos, to: found.pos + found.node.nodeSize }, [paragraph, ...(body.content.toJSON() ?? [])])
          .setTextSelection(found.pos + 1)
          .run()
      },
    }
  },

  addKeyboardShortcuts() {
    const parent = this.parent?.() ?? {}
    return {
      ...parent,
      // Backspace at the start of an empty-or-not summary unwraps this node (the inherited shortcut only knows
      // `details`).
      Backspace: (props) => {
        const { selection, schema } = this.editor.state
        const { empty, $anchor } = selection
        if (!empty || $anchor.parent.type !== schema.nodes.detailsSummary || $anchor.node(-1).type !== this.type) return false
        if ($anchor.parentOffset !== 0) return parent.Backspace?.(props) ?? false
        return this.editor.commands.unsetToggleHeading()
      },
    }
  },

  addNodeView() {
    const parent = this.parent?.()
    return parent ? toggleNodeView(parent) : null
  },
}).configure({ persist: true, HTMLAttributes: { class: 'me-toggle' } })

export const toggleHeadingExtensions = [ToggleHeading, DetailsSummary, DetailsContent]
