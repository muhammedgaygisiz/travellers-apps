/**
 * A creator's blog post about one of their trips (epic #2393, issue #2400).
 *
 * The draft at `/blogPosts/{postId}` is private to its owner. Publishing,
 * through the `publishBlogPost` callable, writes a public copy to
 * `/publishedBlogPosts/{slug}`, served at `bitetribe.app/blog/<slug>`. The
 * trip and its Bites stay private: the copy carries what the page shows and
 * nothing else. See `ssot/domain/blog-post.md`.
 *
 * Everything between the two `blog-post-shared` markers is copied verbatim to
 * `apps/bite-tribe-firebase/functions/src/functions/shared/model/blog-post.ts`,
 * which the publish callable validates with. The Functions project cannot
 * reach a library, and `blog-post-parity.spec.ts` fails the build when the
 * two copies differ.
 */

// <blog-post-shared>
export const BLOG_POSTS_COLLECTION = 'blogPosts';
export const PUBLISHED_BLOG_POSTS_COLLECTION = 'publishedBlogPosts';

/** Mirrored in `firestore.rules`, `match /blogPosts/{postId}`. */
export const BLOG_POST_TITLE_MAX_LENGTH = 120;
/** Mirrored in `firestore.rules`, `match /blogPosts/{postId}`. */
export const BLOG_POST_MAX_BLOCKS = 100;
export const BLOG_HEADING_MAX_LENGTH = 120;
/** Characters of text in one text block, formatting not counted. */
export const BLOG_TEXT_MAX_LENGTH = 5000;
export const BLOG_LINK_MAX_LENGTH = 500;
/** How deep lists may nest inside a text block. */
export const BLOG_LIST_MAX_DEPTH = 3;
export const BLOG_SLUG_MAX_LENGTH = 60;
export const BLOG_BLOCK_ID_MAX_LENGTH = 40;

export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/**
 * The formatting a text block may carry: bold, italic and `https` links
 * (decided 1 December 2026). Nothing else, so the page can build its HTML
 * from an allowlist and no creator can put markup on it.
 */
export type RichTextMark =
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'link'; attrs: { href: string } };

export interface RichTextText {
  type: 'text';
  text: string;
  marks?: RichTextMark[];
}

export interface RichTextHardBreak {
  type: 'hardBreak';
}

export type RichTextInline = RichTextText | RichTextHardBreak;

export interface RichTextParagraph {
  type: 'paragraph';
  content?: RichTextInline[];
}

export interface RichTextListItem {
  type: 'listItem';
  content: RichTextBlockNode[];
}

export interface RichTextBulletList {
  type: 'bulletList';
  content: RichTextListItem[];
}

export interface RichTextOrderedList {
  type: 'orderedList';
  attrs?: { start: number };
  content: RichTextListItem[];
}

export type RichTextBlockNode =
  RichTextParagraph | RichTextBulletList | RichTextOrderedList;

/** A text block's content: the subset of Tiptap's JSON the editor allows. */
export interface RichTextDoc {
  type: 'doc';
  content: RichTextBlockNode[];
}

/** One block of a draft, in the order the post shows them. */
export type BlogBlock =
  | { id: string; type: 'heading'; text: string }
  | { id: string; type: 'text'; doc: RichTextDoc }
  | { id: string; type: 'bite'; biteId: string }
  | { id: string; type: 'youtube'; videoId: string }
  | { id: string; type: 'biteTrail'; biteTrailId: string };

export type BlogBlockType = BlogBlock['type'];

/** A draft at `/blogPosts/{postId}`, private to its owner. */
export interface BlogPost {
  id: string;
  ownerId: string;
  /** The trip the post is about. A trip may have several posts. */
  tripId: string;
  title: string;
  blocks: BlogBlock[];

  createdAt?: string;
  createdAtTimestamp?: number;
  updatedAt?: string;
  updatedAtTimestamp?: number;

  // The fields below are written by the callables only.

  /** The `/blog/` address, made at first publish and kept afterwards. */
  slug?: string;
  /** When the post went live last. Absent while it is not live. */
  publishedAtTimestamp?: number;
  /** When the post first went live: the date the page shows. */
  firstPublishedAtTimestamp?: number;
  /**
   * The draft's `updatedAtTimestamp` when it was published. A different
   * `updatedAtTimestamp` means the draft has changes that are not live yet,
   * whatever either device's clock says.
   */
  publishedVersionTimestamp?: number;
  /** When the post was last taken offline. */
  unpublishedAtTimestamp?: number;
  /**
   * Set when an Operator took the post offline (issue #2398), cleared by the
   * next publish. The creator app shows it as "Unpublished by BiteTribe".
   */
  unpublishedByOperatorAtTimestamp?: number;
}

/** One block of the public copy: what the page shows, copied at publish. */
export type PublishedBlogBlock =
  | { id: string; type: 'heading'; text: string }
  | { id: string; type: 'text'; doc: RichTextDoc }
  | {
      id: string;
      type: 'bite';
      biteId: string;
      name: string;
      place: string;
      imageUrl: string;
      locality?: string;
    }
  | { id: string; type: 'youtube'; videoId: string; thumbnailUrl?: string }
  | {
      id: string;
      type: 'biteTrail';
      biteTrailId: string;
      name: string;
      imageUrl?: string;
      biteCount: number;
      price: number;
      currency?: string;
    };

/**
 * The public copy at `/publishedBlogPosts/{slug}`.
 *
 * Unpublishing leaves a tombstone rather than deleting the document, so the
 * slug stays the post's own: republishing gets the same address, and nobody
 * else's post can take it in between. The page answers a tombstone with 410.
 */
export type PublishedBlogPost =
  | {
      status: 'published';
      slug: string;
      postId: string;
      ownerId: string;
      title: string;
      authorName: string;
      authorPhotoUrl?: string;
      blocks: PublishedBlogBlock[];
      biteCount: number;
      firstPublishedAtTimestamp: number;
      publishedAtTimestamp: number;
    }
  | {
      status: 'unpublished';
      slug: string;
      postId: string;
      ownerId: string;
      unpublishedAtTimestamp: number;
    };

/**
 * Where a draft stands, as the creator app's list labels it. `takenDown` is
 * a post an Operator took offline (issue #2398).
 */
export type BlogPostStatus = 'draft' | 'published' | 'changed' | 'takenDown';

export const blogPostStatusOf = (
  post: Pick<
    BlogPost,
    | 'publishedAtTimestamp'
    | 'publishedVersionTimestamp'
    | 'updatedAtTimestamp'
    | 'unpublishedByOperatorAtTimestamp'
  >,
): BlogPostStatus => {
  if (post.publishedAtTimestamp === undefined) {
    return post.unpublishedByOperatorAtTimestamp === undefined
      ? 'draft'
      : 'takenDown';
  }

  return post.updatedAtTimestamp === post.publishedVersionTimestamp
    ? 'published'
    : 'changed';
};

/**
 * Why `publishBlogPost` refused a post, sent as the error's `details.reason`
 * so the creator app can say it in the creator's words.
 */
export type BlogPublishRefusalReason =
  'invalid-post' | 'no-bite' | 'video-unavailable' | 'video-not-embeddable';

export interface BlogPublishRefusal {
  reason: BlogPublishRefusalReason;
  /** The video concerned, for the two video reasons. */
  videoId?: string;
}

/**
 * YouTube's oEmbed address for a video. It answers 401 or 403 for a video
 * whose owner does not allow embedding, and 404 or 400 for one that does not
 * exist or is private (issue #2395).
 */
export const youTubeOEmbedUrl = (videoId: string): string =>
  `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${videoId}`,
  )}`;

/** Why a draft cannot be published, in words a creator can act on. */
export class BlogPostInvalidError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlogPostInvalidError';
  }
}

const fail = (message: string): never => {
  throw new BlogPostInvalidError(message);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An `https` address of a sensible length, the only link a post may hold. */
export const isAllowedBlogLink = (href: unknown): href is string => {
  if (typeof href !== 'string' || href.length > BLOG_LINK_MAX_LENGTH) {
    return false;
  }

  try {
    return new URL(href).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Checks a text block's Tiptap JSON against the allowlist and returns it
 * rebuilt from the allowed parts only: Tiptap's own link attributes (`target`,
 * `rel`, `class`) are dropped, so the page decides them. Throws a
 * {@link BlogPostInvalidError} on any node, mark or link outside it.
 */
export const parseRichText = (value: unknown): RichTextDoc => {
  let length = 0;

  const contentOf = <T>(
    node: Record<string, unknown>,
    parse: (child: unknown) => T,
    required: boolean,
  ): T[] => {
    const content = node['content'];

    if (content === undefined && !required) {
      return [];
    }

    if (!Array.isArray(content) || (required && content.length === 0)) {
      return fail(`A ${String(node['type'])} must hold content.`);
    }

    return content.map(parse);
  };

  const marksOf = (value: unknown): RichTextMark[] | undefined => {
    if (value === undefined) {
      return undefined;
    }

    if (!Array.isArray(value)) {
      return fail('Text formatting must be a list.');
    }

    const marks = value.map((mark): RichTextMark => {
      const type = isRecord(mark) ? mark['type'] : undefined;

      if (type === 'bold' || type === 'italic') {
        return { type };
      }

      if (type === 'link') {
        const attrs = isRecord(mark) ? mark['attrs'] : undefined;
        const href = isRecord(attrs) ? attrs['href'] : undefined;

        return isAllowedBlogLink(href)
          ? { type, attrs: { href } }
          : fail('A link must be an https address.');
      }

      return fail(`Text cannot be formatted as ${String(type)}.`);
    });

    return marks.length ? marks : undefined;
  };

  const inline = (node: unknown): RichTextInline => {
    if (isRecord(node) && node['type'] === 'hardBreak') {
      return { type: 'hardBreak' };
    }

    if (
      isRecord(node) &&
      node['type'] === 'text' &&
      typeof node['text'] === 'string' &&
      node['text']
    ) {
      const text = node['text'];
      const marks = marksOf(node['marks']);
      length += text.length;

      return marks ? { type: 'text', text, marks } : { type: 'text', text };
    }

    return fail(
      `A paragraph cannot hold ${String(isRecord(node) ? node['type'] : node)}.`,
    );
  };

  const listItem = (node: unknown, depth: number): RichTextListItem =>
    isRecord(node) && node['type'] === 'listItem'
      ? {
          type: 'listItem',
          content: contentOf(node, (child) => block(child, depth), true),
        }
      : fail('A list can hold list items only.');

  const block = (node: unknown, depth: number): RichTextBlockNode => {
    const type = isRecord(node) ? node['type'] : undefined;

    if (isRecord(node) && type === 'paragraph') {
      const content = contentOf(node, inline, false);

      return content.length
        ? { type: 'paragraph', content }
        : { type: 'paragraph' };
    }

    if (isRecord(node) && (type === 'bulletList' || type === 'orderedList')) {
      if (depth >= BLOG_LIST_MAX_DEPTH) {
        return fail(
          `Lists can be nested at most ${BLOG_LIST_MAX_DEPTH} levels deep.`,
        );
      }

      const content = contentOf(
        node,
        (item) => listItem(item, depth + 1),
        true,
      );

      if (type === 'bulletList') {
        return { type, content };
      }

      const attrs = node['attrs'];
      const start = isRecord(attrs) ? attrs['start'] : undefined;

      return typeof start === 'number' && Number.isInteger(start) && start > 1
        ? { type, attrs: { start }, content }
        : { type, content };
    }

    return fail(`A text block cannot hold ${String(type)}.`);
  };

  if (!isRecord(value) || value['type'] !== 'doc') {
    return fail('A text block must be a document.');
  }

  const doc: RichTextDoc = {
    type: 'doc',
    content: contentOf(value, (node) => block(node, 0), true),
  };

  if (length > BLOG_TEXT_MAX_LENGTH) {
    return fail(
      `A text block holds at most ${BLOG_TEXT_MAX_LENGTH} characters.`,
    );
  }

  return doc;
};

const isDocumentId = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 128 &&
  !value.includes('/');

/**
 * Checks a draft's blocks and returns them rebuilt from the allowed fields
 * only. Throws a {@link BlogPostInvalidError} on the first block that is not
 * allowed.
 */
export const parseBlogBlocks = (value: unknown): BlogBlock[] => {
  if (!Array.isArray(value)) {
    return fail('The blocks must be a list.');
  }

  if (value.length > BLOG_POST_MAX_BLOCKS) {
    return fail(`A post holds at most ${BLOG_POST_MAX_BLOCKS} blocks.`);
  }

  const ids = new Set<string>();
  const biteIds = new Set<string>();

  return value.map((block): BlogBlock => {
    if (!isRecord(block)) {
      return fail('A block must be an object.');
    }

    const id = block['id'];

    if (
      typeof id !== 'string' ||
      !id ||
      id.length > BLOG_BLOCK_ID_MAX_LENGTH ||
      ids.has(id)
    ) {
      return fail('Every block needs an id of its own.');
    }

    ids.add(id);

    switch (block['type']) {
      case 'heading': {
        const text =
          typeof block['text'] === 'string' ? block['text'].trim() : '';

        return text && text.length <= BLOG_HEADING_MAX_LENGTH
          ? { id, type: 'heading', text }
          : fail(`A heading needs 1 to ${BLOG_HEADING_MAX_LENGTH} characters.`);
      }
      case 'text':
        return { id, type: 'text', doc: parseRichText(block['doc']) };
      case 'bite': {
        const biteId = block['biteId'];

        if (!isDocumentId(biteId)) {
          return fail('A Bite block names no Bite.');
        }

        if (biteIds.has(biteId)) {
          return fail('A Bite appears twice in the post.');
        }

        biteIds.add(biteId);

        return { id, type: 'bite', biteId };
      }
      case 'youtube': {
        const videoId = block['videoId'];

        return typeof videoId === 'string' &&
          YOUTUBE_VIDEO_ID_PATTERN.test(videoId)
          ? { id, type: 'youtube', videoId }
          : fail('A video block names no YouTube video.');
      }
      case 'biteTrail': {
        const biteTrailId = block['biteTrailId'];

        return isDocumentId(biteTrailId)
          ? { id, type: 'biteTrail', biteTrailId }
          : fail('A BiteTrail block names no BiteTrail.');
      }
      default:
        return fail(`A post cannot hold a ${String(block['type'])} block.`);
    }
  });
};

/** A title with 1 to {@link BLOG_POST_TITLE_MAX_LENGTH} characters, trimmed. */
export const parseBlogTitle = (value: unknown): string => {
  const title = typeof value === 'string' ? value.trim() : '';

  return title && title.length <= BLOG_POST_TITLE_MAX_LENGTH
    ? title
    : fail(`A title needs 1 to ${BLOG_POST_TITLE_MAX_LENGTH} characters.`);
};

/** Letters Unicode decomposition does not reduce to ASCII. */
const SLUG_LETTERS: Record<string, string> = {
  ß: 'ss',
  đ: 'd',
  ð: 'd',
  ı: 'i',
  ł: 'l',
  ø: 'o',
  æ: 'ae',
  œ: 'oe',
  þ: 'th',
};

/**
 * The `/blog/` address made from a title: lowercase ASCII letters and digits
 * joined by single hyphens, at most {@link BLOG_SLUG_MAX_LENGTH} characters.
 * "Phở in Hà Nội!" becomes `pho-in-ha-noi`. A title with no letter or digit
 * left becomes `post`.
 */
export const slugifyBlogTitle = (title: string): string => {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ßđðıłøæœþ]/g, (letter) => SLUG_LETTERS[letter] ?? '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, BLOG_SLUG_MAX_LENGTH)
    .replace(/^-+|-+$/g, '');

  return slug || 'post';
};

/**
 * The `n`th address to try for a title whose plain slug is taken: `base-2`,
 * `base-3`, and so on, cut so the whole stays within the length limit.
 */
export const numberedBlogSlug = (base: string, n: number): string => {
  if (n <= 1) {
    return base;
  }

  const suffix = `-${n}`;
  const head = base
    .slice(0, BLOG_SLUG_MAX_LENGTH - suffix.length)
    .replace(/-+$/g, '');

  return `${head || 'post'}${suffix}`;
};
/** The YouTube hosts whose links name a video the way {@link parseYouTubeVideoId} reads. */
const YOUTUBE_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
];

/**
 * The video id in a YouTube link (issue #2395), or `undefined` for anything
 * else. Reads `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`,
 * `youtube.com/embed/` and `youtube.com/live/`, so a creator pastes whatever
 * the share button gave them. A post stores the id only, never the link.
 */
export const parseYouTubeVideoId = (link: string): string | undefined => {
  let url: URL;

  try {
    url = new URL(link.trim());
  } catch {
    return undefined;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return undefined;
  }

  const host = url.hostname.toLowerCase();
  const [, first, second] = url.pathname.split('/');
  let id: string | null | undefined;

  if (host === 'youtu.be') {
    id = first;
  } else if (YOUTUBE_HOSTS.includes(host)) {
    id =
      first === 'watch'
        ? url.searchParams.get('v')
        : ['shorts', 'embed', 'live'].includes(first ?? '')
          ? second
          : undefined;
  }

  return id && YOUTUBE_VIDEO_ID_PATTERN.test(id) ? id : undefined;
};

/** YouTube's own thumbnail of a video, which publishing copies (issue #2395). */
export const youTubeThumbnailUrl = (videoId: string): string =>
  `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

/** The video on YouTube, where the page links when it cannot play it. */
export const youTubeWatchUrl = (videoId: string): string =>
  `https://www.youtube.com/watch?v=${videoId}`;

/**
 * The player a click loads (decided 1 December 2026): YouTube's no-cookie
 * host, so nothing reaches YouTube until the reader asks for the video.
 */
export const youTubeEmbedUrl = (videoId: string): string =>
  `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`;
// </blog-post-shared>
