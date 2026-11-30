import { Extension } from '@tiptap/core'
import { type EditorState, NodeSelection, Plugin, PluginKey, Selection } from '@tiptap/pm/state'

export const initialCaretKey = new PluginKey<boolean>('initialCaret')

/**
 * The first text position instead of the selection, when nobody has touched the page yet and the selection is the
 * node selection ProseMirror puts at a document's start (any other node selection was made on purpose).
 */
function textInstead(state: EditorState, touched: boolean): Selection | null {
  const sel = state.selection
  if (touched || !(sel instanceof NodeSelection) || !sel.eq(Selection.atStart(state.doc))) return null
  return Selection.findFrom(state.doc.resolve(0), 1, true)
}

/**
 * A page that opens with a block that is no text (a page link, a database, an embed…) is not shown with that block
 * selected. ProseMirror puts a fresh document's selection at its start, which for such a block is a node selection:
 * the block was painted with the selection highlight (Planner's first "Work" page link looked green beside its gray
 * neighbours) until the reader clicked somewhere. Notion selects nothing on load. Until the reader first touches the
 * page (a pointer or a key anywhere, or the editor's focus), a node selection becomes the first text position, or
 * stays as it is when the document has none.
 */
export const InitialCaret = Extension.create({
  name: 'initialCaret',
  addProseMirrorPlugins() {
    let touched = false
    const touch = () => {
      touched = true
    }
    return [
      new Plugin<boolean>({
        key: initialCaretKey,
        view(view) {
          const doc = view.dom.ownerDocument
          const events = ['pointerdown', 'keydown'] as const
          for (const e of events) doc.addEventListener(e, touch, { capture: true, passive: true })
          view.dom.addEventListener('focus', touch)
          // A document given at creation has no transaction to correct: look once the view is up.
          queueMicrotask(() => {
            const text = view.isDestroyed ? null : textInstead(view.state, touched)
            if (text) view.dispatch(view.state.tr.setSelection(text).setMeta('addToHistory', false))
          })
          return {
            destroy() {
              for (const e of events) doc.removeEventListener(e, touch, { capture: true })
              view.dom.removeEventListener('focus', touch)
            },
          }
        },
        appendTransaction(_trs, _old, state) {
          const text = textInstead(state, touched)
          return text ? state.tr.setSelection(text).setMeta('addToHistory', false) : null
        },
      }),
    ]
  },
})
