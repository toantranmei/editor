import { defineAsyncComponent, getCurrentInstance, h, inject, type InjectionKey, type Ref } from 'vue'
import ViewSkeleton from './components/ViewSkeleton.vue'
import { layouts } from './layout'
import { databaseMessages } from './messages'
import type { ViewType } from './types'

/**
 * Last rendered height of an inline database (`<databaseId>:<viewId>`), its placeholder size while it loads again
 * (kept across reloads, `layout.ts`).
 */
export const reservedHeights = {
  get: (key: string) => layouts.get(key)?.height,
  set: (key: string, height: number) => layouts.set(key, { height }),
}

/** "Loading…" in the editor's locale, provided by the node view (the async wrapper passes no props down). */
export const loadingTextKey: InjectionKey<Ref<string>> = Symbol('me-db-loading-text')
/** The layout the loading database had last time (node view), drawn while the chunk loads. */
export const loadingLayoutKey: InjectionKey<Ref<ViewType | undefined>> = Symbol('me-db-loading-layout')

const Loading = {
  name: 'DatabaseLoading',
  setup() {
    const text = inject(loadingTextKey, null)
    // Standalone `<DatabaseView :locale>` (full-page route): read the locale given to the async wrapper.
    type Messages = Parameters<typeof databaseMessages>[1]
    const props = getCurrentInstance()?.parent?.vnode.props as { locale?: string, messages?: Messages, options?: { messages?: Messages } } | null | undefined
    // Same precedence as DatabaseView: the `messages` prop, then `options.messages`.
    const fallback = databaseMessages(props?.locale ?? 'vi', props?.messages ?? props?.options?.messages).loading
    const layout = inject(loadingLayoutKey, null)
    return () => h(ViewSkeleton, { type: layout?.value, text: text?.value ?? fallback })
  },
}

/**
 * `<DatabaseView>` as an async component: the database UI (tables, views, TanStack) is a separate chunk, loaded the
 * first time a database is shown, so pages without one never download it.
 */
export const DatabaseView = defineAsyncComponent({
  loader: () => import('./DatabaseView.vue'),
  // Keeps the block's space while the chunk loads (sized by CSS, `.me-db-empty.is-loading`).
  loadingComponent: Loading,
  delay: 0,
})
