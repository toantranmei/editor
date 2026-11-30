import { Node } from '@tiptap/core'
import { blockNodeView } from '../nodeviews/renderer'
import BreadcrumbView from '../nodeviews/BreadcrumbView.vue'

/** One page on the path to the current page (root first, the current page last). */
/** `icon`: an emoji, or an image URL (shown as the image). */
export interface BreadcrumbItem { id: string, title: string, icon?: string | null, href?: string | null }

export interface BreadcrumbOptions {
  /**
   * The path of the page being edited, from the host's page tree. Read reactively: return reactive data (or read
   * refs inside) and the breadcrumb follows renames and moves.
   */
  path: (() => BreadcrumbItem[]) | null
  /** Opens a page of the path (the host's router); without it links follow their `href`. */
  open: ((id: string) => void) | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    breadcrumb: {
      setBreadcrumb: () => ReturnType
    }
  }
}

/** The path of parent pages (Notion's breadcrumb block). Has no attributes: the path comes from the host. */
export const Breadcrumb = Node.create<BreadcrumbOptions>({
  name: 'breadcrumb',
  group: 'block',
  atom: true,
  draggable: true,

  addOptions: () => ({ path: null, open: null }),

  parseHTML() {
    return [{ tag: 'nav[data-type="breadcrumb"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['nav', { ...HTMLAttributes, 'data-type': 'breadcrumb' }]
  },

  addCommands() {
    return {
      setBreadcrumb: () => ({ commands }) => commands.insertContent({ type: this.name }),
    }
  },

  addNodeView() {
    return blockNodeView(BreadcrumbView)
  },
})
