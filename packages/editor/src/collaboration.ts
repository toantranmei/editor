import { type AnyExtension, Extension, type JSONContent } from '@tiptap/core'
import Collaboration from '@tiptap/extension-collaboration'
import type { Schema } from '@tiptap/pm/model'
import { type EditorState, Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON, ySyncPluginKey } from '@tiptap/y-tiptap'
import * as Y from 'yjs'
import { type MeiPresence, presenceExtension } from './presence'

export {
  labelBackground, PRESENCE_COLORS, presenceColor, refreshPresence, scrollToPeer, type MeiPresence, type PresenceUser,
} from './presence'

/**
 * `<MeiEditor :collaboration>`: the editor reads and writes a Yjs document instead of `v-model`.
 * Read once, at mount (like `blocks`).
 */
export interface MeiCollaboration {
  /** The shared document. It is the source of truth: `modelValue` is never loaded into it. */
  document: Y.Doc
  /** Name of the `Y.XmlFragment` in `document` that holds the editor content. Default `'default'`. */
  field?: string
  /**
   * Remote carets, selections and active blocks over a `y-protocols` awareness; the local selection is published
   * to it (throttled, not when read-only). Names and colours come only from `resolveUser`.
   */
  presence?: MeiPresence
}

/**
 * Renders the Y.Doc into the editor once, when the editor view is created.
 *
 * Without a `mapping`, y-tiptap's sync plugin re-renders the whole document (and dispatches a
 * transaction) every time plugin views are re-created, i.e. on every `editor.registerPlugin()`
 * (drag handle, bubble menus…). That dispatch runs while ProseMirror is still creating plugin
 * views, so the view re-creates them a second time: every plugin view after the sync plugin
 * exists twice. The Yjs undo plugin's view is one of them, and when both copies are destroyed
 * the undo manager loses itself from its tracked origins, so undo steps are never recorded on
 * the redo stack — redo never works (KS-BUG-10). The nested render was also overwritten by the
 * state update around it, leaving the binding's mapping pointing at stale nodes (the first local
 * edit after mount was reverted). Passing our own `mapping` turns those re-renders off; this
 * plugin does the first render instead.
 */
interface SyncBinding { prosemirrorView: unknown, _forceRerender: () => void }

/**
 * The binding of the sync plugin in `view`. Read from the plugin itself: when the editor is
 * mounted again (`editor.unmount(); editor.mount(el)`) the plugins are re-created but the
 * state keeps the old plugin state, whose binding has no view any more.
 */
function syncBinding(view: EditorView): SyncBinding | null {
  const plugin = view.state.plugins.find(p => p.spec.key === ySyncPluginKey)
    // A second copy of y-tiptap in the app has its own key object: match by name too.
    ?? view.state.plugins.find(p => (p as unknown as { key: string }).key === 'y-sync$')
  const init = plugin?.spec.state?.init as ((config: object, state: EditorState) => { binding?: SyncBinding }) | undefined
  const binding = init?.call(plugin, {}, view.state)?.binding
  return binding && typeof binding._forceRerender === 'function' ? binding : null
}

const firstRender = Extension.create({
  name: 'meiCollaborationFirstRender',
  addProseMirrorPlugins() {
    const editor = this.editor
    // The view each binding was rendered into: render once per binding and view.
    const rendered = new WeakMap<SyncBinding, unknown>()
    // Set when the document can't be loaded. Sticky: the `editable` prop below wins over any
    // later setEditable(true) (e.g. MeiEditor's `editable` watcher).
    let broken = false
    return [new Plugin({
      key: new PluginKey('meiCollaborationFirstRender'),
      props: { editable: () => !broken },
      view: (view) => {
        const binding = syncBinding(view)
        if (!binding || binding.prosemirrorView !== view) {
          // Nothing would ever load the document, and the first edit would overwrite the shared
          // one with this empty editor: refuse to edit.
          broken = true
          console.error('[MeiEditor] Collaboration: the Yjs sync plugin was not found (two copies of @tiptap/y-tiptap?). The editor is read-only.')
          queueMicrotask(() => !editor.isDestroyed && editor.setEditable(false))
          return {}
        }
        if (rendered.get(binding) !== view) {
          rendered.set(binding, view)
          binding._forceRerender()
        }
        return {}
      },
    })]
  },
})

/**
 * Tiptap extensions for a collaborative editor: Yjs sync + Yjs undo (Mod-z / Mod-Shift-z / Mod-y), and presence
 * when `options.presence` is given.
 * Use with `createExtensions({ ..., undoRedo: false })` — the built-in history must be off.
 * Kept in its own module (`@toantranmei/editor/collaboration`) so editors without collaboration never load Yjs.
 */
export function collaborationExtensions(options: MeiCollaboration): AnyExtension[] {
  return [
    Collaboration.configure({
      document: options.document,
      field: options.field ?? 'default',
      ySyncOptions: { mapping: new Map() },
    }),
    firstRender,
    ...(options.presence ? [presenceExtension(options.presence)] : []),
  ]
}

/**
 * Replaces the content of `document` (its `field` fragment) with `content`, in one Yjs
 * transaction. Use it to seed a new shared document, e.g. a synced block created from
 * existing blocks. `schema` is the editor's (`editor.schema`); invalid content throws.
 */
export function fillDocument(document: Y.Doc, content: JSONContent, schema: Schema, field = 'default'): void {
  const fragment = document.getXmlFragment(field)
  document.transact(() => {
    if (fragment.length) fragment.delete(0, fragment.length)
    prosemirrorJSONToYXmlFragment(schema, content, fragment)
  })
}

/**
 * Appends editor blocks at the end of `document` (e.g. blocks dropped onto a link to that page), in one transaction
 * with `origin`. The blocks go through `schema` like `fillDocument`, so what lands is what an editor would write.
 */
export function appendToDocument(document: Y.Doc, blocks: JSONContent[], schema: Schema, field = 'default', origin?: unknown): void {
  if (!blocks.length) return
  const scratch = new Y.Doc()
  const staged = scratch.getXmlFragment('default')
  prosemirrorJSONToYXmlFragment(schema, { type: 'doc', content: blocks }, staged)
  // The schema writes elements and text only (no hooks).
  const copies = staged.toArray().map(item => item.clone()) as (Y.XmlElement | Y.XmlText)[]
  const fragment = document.getXmlFragment(field)
  document.transact(() => fragment.insert(fragment.length, copies), origin)
  scratch.destroy()
}

/**
 * Removes `blocks` (editor JSON, as given to `appendToDocument`) from the top level of `document`: the first run of
 * top-level blocks equal to them, in one transaction with `origin`. False when they are not there as they were (edited
 * or gone): nothing is removed then.
 */
export function removeFromDocument(document: Y.Doc, blocks: JSONContent[], schema: Schema, field = 'default', origin?: unknown): boolean {
  if (!blocks.length) return false
  const scratch = new Y.Doc()
  const staged = scratch.getXmlFragment('default')
  prosemirrorJSONToYXmlFragment(schema, { type: 'doc', content: blocks }, staged)
  const wanted = staged.toArray().map(item => item.toString())
  scratch.destroy()
  const fragment = document.getXmlFragment(field)
  const have = fragment.toArray().map(item => item.toString())
  for (let i = 0; i + wanted.length <= have.length; i++) {
    if (wanted.every((w, k) => have[i + k] === w)) {
      document.transact(() => fragment.delete(i, wanted.length), origin)
      return true
    }
  }
  return false
}

/** The content of `document` as editor JSON (`{ type: 'doc', content }`), e.g. for `renderHTML`. */
export function documentToJSON(document: Y.Doc, field = 'default'): JSONContent {
  return yXmlFragmentToProsemirrorJSON(document.getXmlFragment(field)) as JSONContent
}
