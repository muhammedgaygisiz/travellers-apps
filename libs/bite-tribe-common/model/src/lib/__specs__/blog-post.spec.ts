import {
  BLOG_LIST_MAX_DEPTH,
  BLOG_POST_MAX_BLOCKS,
  BLOG_SLUG_MAX_LENGTH,
  BLOG_SLUG_PATTERN,
  BLOG_TEXT_MAX_LENGTH,
  BlogPostInvalidError,
  blogPostStatusOf,
  isAllowedBlogLink,
  numberedBlogSlug,
  parseBlogBlocks,
  parseBlogTitle,
  parseRichText,
  parseYouTubeVideoId,
  slugifyBlogTitle,
  youTubeEmbedUrl,
  youTubeThumbnailUrl,
  youTubeWatchUrl,
} from '../blog-post';

const paragraph = (...content: unknown[]): Record<string, unknown> => ({
  type: 'paragraph',
  content,
});

const doc = (...content: unknown[]): Record<string, unknown> => ({
  type: 'doc',
  content,
});

const text = (value: string, marks?: unknown[]): Record<string, unknown> =>
  marks ? { type: 'text', text: value, marks } : { type: 'text', text: value };

const list = (
  type: 'bulletList' | 'orderedList',
  ...items: unknown[][]
): Record<string, unknown> => ({
  type,
  content: items.map((content) => ({ type: 'listItem', content })),
});

describe('parseRichText', () => {
  it('keeps paragraphs, bold, italic, https links, line breaks and lists', () => {
    const value = doc(
      paragraph(
        text('Eat '),
        text('here', [{ type: 'bold' }, { type: 'italic' }]),
        { type: 'hardBreak' },
        text('menu', [
          { type: 'link', attrs: { href: 'https://example.com/menu' } },
        ]),
      ),
      list('bulletList', [paragraph(text('Phở'))]),
      list('orderedList', [paragraph(text('One'))]),
      { type: 'paragraph' },
    );

    expect(parseRichText(value)).toEqual(value);
  });

  it("drops Tiptap's own link attributes and keeps the href only", () => {
    const parsed = parseRichText(
      doc(
        paragraph(
          text('menu', [
            {
              type: 'link',
              attrs: {
                href: 'https://example.com',
                target: '_blank',
                rel: 'noopener',
                class: 'evil',
              },
            },
          ]),
        ),
      ),
    );

    expect(parsed.content[0]).toEqual(
      paragraph(
        text('menu', [
          { type: 'link', attrs: { href: 'https://example.com' } },
        ]),
      ),
    );
  });

  it('keeps an ordered list start above 1 only', () => {
    const start = (value: unknown): unknown =>
      parseRichText(
        doc({
          ...list('orderedList', [paragraph(text('x'))]),
          attrs: { start: value, type: null },
        }),
      ).content[0];

    expect(start(4)).toMatchObject({ attrs: { start: 4 } });
    expect(start(1)).not.toHaveProperty('attrs');
    expect(start('4')).not.toHaveProperty('attrs');
  });

  it.each([
    ['javascript:', 'javascript:alert(1)'],
    ['http:', 'http://example.com'],
    ['a data URL', 'data:text/html,<script>'],
    ['a relative path', '/eat/berlin'],
    ['an overlong address', `https://example.com/${'x'.repeat(500)}`],
  ])('refuses a link to %s', (_, href) => {
    expect(() =>
      parseRichText(
        doc(paragraph(text('x', [{ type: 'link', attrs: { href } }]))),
      ),
    ).toThrow(BlogPostInvalidError);
  });

  it.each([
    ['an underline', doc(paragraph(text('x', [{ type: 'underline' }])))],
    [
      'a colour',
      doc(
        paragraph(text('x', [{ type: 'textStyle', attrs: { color: '#f00' } }])),
      ),
    ],
    ['a heading node', doc({ type: 'heading', content: [text('x')] })],
    ['an image', doc({ type: 'image', attrs: { src: 'https://x/y.png' } })],
    ['raw HTML', doc(paragraph({ type: 'html', html: '<script>' }))],
    ['an empty text node', doc(paragraph(text('')))],
    ['a list without items', doc({ type: 'bulletList', content: [] })],
    [
      'a list holding a paragraph',
      doc({ type: 'bulletList', content: [paragraph(text('x'))] }),
    ],
    ['an empty document', doc()],
    ['a string', '<p>x</p>'],
  ])('refuses %s', (_, value) => {
    expect(() => parseRichText(value)).toThrow(BlogPostInvalidError);
  });

  it(`refuses lists nested deeper than ${BLOG_LIST_MAX_DEPTH}`, () => {
    const nested = (depth: number): Record<string, unknown> =>
      depth === 1
        ? list('bulletList', [paragraph(text('x'))])
        : list('bulletList', [paragraph(text('x')), nested(depth - 1)]);

    expect(() => parseRichText(doc(nested(BLOG_LIST_MAX_DEPTH)))).not.toThrow();
    expect(() => parseRichText(doc(nested(BLOG_LIST_MAX_DEPTH + 1)))).toThrow(
      BlogPostInvalidError,
    );
  });

  it(`refuses more than ${BLOG_TEXT_MAX_LENGTH} characters, across nodes`, () => {
    const half = 'x'.repeat(BLOG_TEXT_MAX_LENGTH / 2);

    expect(() =>
      parseRichText(doc(paragraph(text(half)), paragraph(text(half)))),
    ).not.toThrow();
    expect(() =>
      parseRichText(doc(paragraph(text(half)), paragraph(text(`${half}x`)))),
    ).toThrow(BlogPostInvalidError);
  });
});

describe('isAllowedBlogLink', () => {
  it('allows https only', () => {
    expect(isAllowedBlogLink('https://www.instagram.com/x')).toBe(true);
    expect(isAllowedBlogLink('mailto:a@b.c')).toBe(false);
    expect(isAllowedBlogLink(undefined)).toBe(false);
  });
});

describe('parseBlogBlocks', () => {
  const block = (over: Record<string, unknown>): Record<string, unknown> => ({
    id: 'b1',
    ...over,
  });

  it('rebuilds every block type from its allowed fields', () => {
    expect(
      parseBlogBlocks([
        { id: 'h', type: 'heading', text: '  Day 1  ', extra: true },
        { id: 't', type: 'text', doc: doc(paragraph(text('Hi'))) },
        { id: 'b', type: 'bite', biteId: 'bite-1' },
        { id: 'y', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
        { id: 'r', type: 'biteTrail', biteTrailId: 'trail-1' },
      ]),
    ).toEqual([
      { id: 'h', type: 'heading', text: 'Day 1' },
      { id: 't', type: 'text', doc: doc(paragraph(text('Hi'))) },
      { id: 'b', type: 'bite', biteId: 'bite-1' },
      { id: 'y', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
      { id: 'r', type: 'biteTrail', biteTrailId: 'trail-1' },
    ]);
  });

  it.each([
    ['an unknown block type', [block({ type: 'html', html: '<b>' })]],
    ['an empty heading', [block({ type: 'heading', text: '  ' })]],
    [
      'a heading over 120 characters',
      [block({ type: 'heading', text: 'x'.repeat(121) })],
    ],
    ['a Bite id with a slash', [block({ type: 'bite', biteId: 'a/b' })]],
    [
      'the same Bite twice',
      [
        block({ type: 'bite', biteId: 'x' }),
        { id: 'b2', type: 'bite', biteId: 'x' },
      ],
    ],
    ['a malformed video id', [block({ type: 'youtube', videoId: 'abc' })]],
    ['a block without an id', [{ type: 'bite', biteId: 'x' }]],
    [
      'two blocks with one id',
      [
        block({ type: 'heading', text: 'a' }),
        block({ type: 'heading', text: 'b' }),
      ],
    ],
    [
      'blocks that are not a list',
      { 0: block({ type: 'heading', text: 'a' }) },
    ],
  ])('refuses %s', (_, value) => {
    expect(() => parseBlogBlocks(value)).toThrow(BlogPostInvalidError);
  });

  it(`refuses more than ${BLOG_POST_MAX_BLOCKS} blocks`, () => {
    const blocks = Array.from({ length: BLOG_POST_MAX_BLOCKS + 1 }, (_, i) => ({
      id: `h${i}`,
      type: 'heading',
      text: 'x',
    }));

    expect(() => parseBlogBlocks(blocks.slice(1))).not.toThrow();
    expect(() => parseBlogBlocks(blocks)).toThrow(BlogPostInvalidError);
  });
});

describe('parseBlogTitle', () => {
  it('trims a title and refuses an empty or overlong one', () => {
    expect(parseBlogTitle('  Hanoi  ')).toBe('Hanoi');
    expect(() => parseBlogTitle(' ')).toThrow(BlogPostInvalidError);
    expect(() => parseBlogTitle('x'.repeat(121))).toThrow(BlogPostInvalidError);
  });
});

describe('slugifyBlogTitle', () => {
  it.each([
    ['Hanoi street food', 'hanoi-street-food'],
    ['Phở in Hà Nội!', 'pho-in-ha-noi'],
    ['Đà Lạt', 'da-lat'],
    ['Kayseri mantı', 'kayseri-manti'],
    ['Straße & Bier', 'strasse-bier'],
    ['  --Ørsted--  ', 'orsted'],
    ['東京', 'post'],
  ])('makes %s into %s', (title, slug) => {
    expect(slugifyBlogTitle(title)).toBe(slug);
  });

  it(`keeps a long title within ${BLOG_SLUG_MAX_LENGTH} characters, with no trailing hyphen`, () => {
    const slug = slugifyBlogTitle('word '.repeat(30));

    expect(slug.length).toBeLessThanOrEqual(BLOG_SLUG_MAX_LENGTH);
    expect(slug).toMatch(BLOG_SLUG_PATTERN);
  });
});

describe('numberedBlogSlug', () => {
  it('numbers a taken slug from 2, within the length limit', () => {
    expect(numberedBlogSlug('hanoi', 1)).toBe('hanoi');
    expect(numberedBlogSlug('hanoi', 2)).toBe('hanoi-2');

    const long = numberedBlogSlug('a'.repeat(BLOG_SLUG_MAX_LENGTH), 12);
    expect(long.length).toBe(BLOG_SLUG_MAX_LENGTH);
    expect(long).toMatch(/-12$/);
    expect(long).toMatch(BLOG_SLUG_PATTERN);
  });
});

describe('blogPostStatusOf', () => {
  it('tells a draft, a live post and one with changes not live apart', () => {
    expect(blogPostStatusOf({ updatedAtTimestamp: 5 })).toBe('draft');
    expect(
      blogPostStatusOf({
        updatedAtTimestamp: 5,
        publishedAtTimestamp: 9,
        publishedVersionTimestamp: 5,
      }),
    ).toBe('published');
    expect(
      blogPostStatusOf({
        updatedAtTimestamp: 7,
        publishedAtTimestamp: 9,
        publishedVersionTimestamp: 5,
      }),
    ).toBe('changed');
  });

  it('tells a post an Operator took offline apart from a draft (#2398)', () => {
    expect(
      blogPostStatusOf({
        updatedAtTimestamp: 5,
        unpublishedByOperatorAtTimestamp: 9,
      }),
    ).toBe('takenDown');
  });
});

describe('parseYouTubeVideoId', () => {
  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?si=share-token',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    '  http://www.youtube.com/watch?v=dQw4w9WgXcQ  ',
  ])('reads the video id from %s', (link) => {
    expect(parseYouTubeVideoId(link)).toBe('dQw4w9WgXcQ');
  });

  it.each([
    'https://vimeo.com/123456',
    'https://www.youtube.com/channel/UCabc',
    'https://www.youtube.com/watch?v=short',
    'https://youtu.be/',
    'https://evil.example/watch?v=dQw4w9WgXcQ',
    'javascript:alert(1)',
    'dQw4w9WgXcQ',
    '',
  ])('refuses %s', (link) => {
    expect(parseYouTubeVideoId(link)).toBeUndefined();
  });

  it('builds the thumbnail, watch and no-cookie player addresses', () => {
    expect(youTubeThumbnailUrl('dQw4w9WgXcQ')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    expect(youTubeWatchUrl('dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(youTubeEmbedUrl('dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1',
    );
  });
});
