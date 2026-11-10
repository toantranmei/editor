import { type Editor, type JSONContent, Node } from '@tiptap/core'
import { blockNodeView } from '../nodeviews/renderer'
import ButtonView from '../nodeviews/ButtonView.vue'
import { safeUrl } from '../safe-url'
import { type ButtonAction, validButtonActions } from './button-actions'

export { BUTTON_ACTION_TYPES, validButtonActions, type ButtonAction, type ButtonActionType, type ButtonActionValue } from './button-actions'

/** Where a button runs: its editor and its position (the button node is at `pos`). */
export interface ButtonContext { editor: Editor, pos: number }

export interface ButtonOptions {
  /**
   * Runs what the editor cannot run itself: `add_row`, `set_props` (database operations) and `open_page` (the
   * host's router). Without it those steps do nothing.
   */
  onAction: ((action: ButtonAction, context: ButtonContext) => void | Promise<void>) | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    button: {
      setButton: (attrs?: { label?: string, actions?: ButtonAction[] }) => ReturnType
    }
  }
}

/** Copies blocks for insertion: new block ids (the editor assigns them), the rest as stored. */
const withoutIds = (node: JSONContent): JSONContent => {
  const { id: _id, ...attrs } = node.attrs ?? {}
  return {
    ...node,
    ...(node.attrs ? { attrs } : {}),
    ...(node.content ? { content: node.content.map(withoutIds) } : {}),
  }
}

/**
 * Runs the button at `pos`, step by step: `insert_blocks` (editable editors only) and `open_url` here, the other
 * steps through `onAction`. A failing step stops the ones after it.
 */
export async function runButtonActions(editor: Editor, pos: number, options: ButtonOptions): Promise<void> {
  const node = editor.state.doc.nodeAt(pos)
  if (!node || node.type.name !== 'button') return
  let at = pos
  for (const action of validButtonActions(node.attrs.actions)) {
    if (action.type === 'insert_blocks') {
      if (!editor.isEditable || !action.blocks.length) continue
      const button = editor.state.doc.nodeAt(at)
      if (!button || button.type.name !== 'button') return
      const target = action.position === 'above' ? at : at + button.nodeSize
      const before = editor.state.doc.content.size
      editor.chain().insertContentAt(target, action.blocks.map(withoutIds), { updateSelection: false }).run()
      if (action.position === 'above') at += editor.state.doc.content.size - before
      continue
    }
    if (action.type === 'open_url') {
      const url = safeUrl(action.url)
      if (url && /^(?:https?:|mailto:)/i.test(url)) window.open(url, '_blank', 'noopener,noreferrer')
      continue
    }
    await options.onAction?.(action, { editor, pos: at })
  }
}

/** Notion's button block: a label and the steps it runs when clicked. */
export const Button = Node.create<ButtonOptions>({
  name: 'button',
  group: 'block',
  atom: true,
  draggable: true,

  addOptions: () => ({ onAction: null }),

  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: el => el.querySelector('button')?.textContent ?? '',
        renderHTML: () => ({}),
      },
      actions: {
        default: [],
        parseHTML: (el) => {
          try {
            return validButtonActions(JSON.parse(el.getAttribute('data-actions') ?? '[]'))
          }
          catch {
            return []
          }
        },
        renderHTML: attrs => ({ 'data-actions': JSON.stringify(validButtonActions(attrs.actions)) }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="button"]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['div', { ...HTMLAttributes, 'data-type': 'button' }, ['button', { type: 'button' }, node.attrs.label || '']]
  },

  addCommands() {
    return {
      setButton: attrs => ({ commands }) => commands.insertContent({ type: this.name, attrs }),
    }
  },

  addNodeView() {
    return blockNodeView(ButtonView)
  },
})
