import { Bookmark as BookmarkIcon, Image, Video } from '@lucide/vue'
import { isNode } from '../block-items'
import { defineBlock } from '../define-block'
import { Bookmark, type BookmarkOptions } from '../extensions/bookmark'
import { DEFAULT_EMBED_HOSTS, Embed, type EmbedOptions } from '../extensions/embed'
import { ImageBlock } from '../extensions/image-block'

/** Images: upload (see the `uploadImage` prop) or paste a link. */
export const image = defineBlock({
  name: 'image',
  nodes: ['image'],
  extensions: () => [ImageBlock],
  items: () => [{
    id: 'image',
    icon: Image,
    group: 'media',
    keywords: ['image', 'photo', 'picture', 'img', 'anh', 'hinh anh', '图片', '图像'],
    insert: c => c.insertContent({ type: 'image', attrs: { src: null } }),
    matches: isNode('image'),
  }],
})

/**
 * Players, PDF viewer and sandboxed iframes. `embed.configure({ hosts })` sets the hosts always framed (default
 * `DEFAULT_EMBED_HOSTS`); `resolve` asks the app about any other link (framed when its site allows it, Notion's rule),
 * else other hosts become bookmark cards.
 */
export const embed = defineBlock<EmbedOptions>({
  name: 'embed',
  defaults: { hosts: DEFAULT_EMBED_HOSTS, resolve: null },
  nodes: ['embed'],
  extensions: o => [Embed.configure(o)],
  items: () => [{
    id: 'embed',
    icon: Video,
    group: 'media',
    keywords: ['video', 'youtube', 'embed', 'iframe', 'vimeo', 'nhung', '视频', '嵌入'],
    insert: c => c.setEmbed({ src: null }),
    matches: isNode('embed'),
  }],
})

/** Web bookmarks: a link as a card. `bookmark.configure({ fetchMeta })` fills in title, description and image. */
export const bookmark = defineBlock<BookmarkOptions>({
  name: 'bookmark',
  defaults: { fetchMeta: null, timeout: 5000 },
  nodes: ['bookmark'],
  extensions: o => [Bookmark.configure(o)],
  items: () => [{
    id: 'bookmark',
    icon: BookmarkIcon,
    group: 'media',
    keywords: ['bookmark', 'link', 'web', 'url', 'preview', 'the link', '书签', '链接'],
    insert: c => c.setBookmark(),
    matches: isNode('bookmark'),
  }],
})
