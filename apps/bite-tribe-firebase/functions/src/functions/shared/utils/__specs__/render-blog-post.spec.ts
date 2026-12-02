import type { PublishedBlogPost } from '../../model/blog-post';
import {
  appOrigin,
  blogDescription,
  blogPostJsonLd,
  plainTextOf,
  renderBlogIndex,
  renderBlogPost,
  renderRichText,
} from '../render-blog-post';

type Published = Extract<PublishedBlogPost, { status: 'published' }>;

const post = (over: Partial<Published> = {}): Published => ({
  status: 'published',
  slug: 'hanoi-street-food',
  postId: 'post-1',
  ownerId: 'creator',
  title: 'Hanoi street food',
  authorName: 'Lena Travels',
  authorPhotoUrl: 'https://img.test/lena.jpg',
  blocks: [
    { id: 'h', type: 'heading', text: 'Day 1' },
    {
      id: 't',
      type: 'text',
      doc: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Plastic stools everywhere.' }],
          },
        ],
      },
    },
    {
      id: 'b',
      type: 'bite',
      biteId: 'bite-1',
      name: 'Bún chả',
      place: 'Hương Liên',
      imageUrl: 'https://img.test/bun-cha.jpg',
      locality: 'Hanoi',
    },
    {
      id: 'y',
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      thumbnailUrl: 'https://storage.test/thumb.jpg',
    },
    {
      id: 'r',
      type: 'biteTrail',
      biteTrailId: 'trail-1',
      name: 'Hanoi in five bites',
      imageUrl: 'https://img.test/trail.jpg',
      biteCount: 5,
      price: 0,
      currency: 'EUR',
    },
  ],
  biteCount: 1,
  firstPublishedAtTimestamp: Date.UTC(2026, 1, 12, 12),
  publishedAtTimestamp: Date.UTC(2026, 1, 14, 12),
  ...over,
});

describe('renderBlogPost', () => {
  const html = renderBlogPost(post(), 'production');

  it('renders the title, author, date and every block in order', () => {
    expect(html).toContain('<h1>Hanoi street food</h1>');
    expect(html).toContain('Lena Travels');
    expect(html).toContain('12 Feb 2026 · 1 Bite');
    expect(html).toContain('Blog · Hanoi');
    const article = html.slice(html.indexOf('<article'));
    const order = [
      '<h2>Day 1</h2>',
      'Plastic stools',
      'Bún chả',
      'data-video',
      'Hanoi in five bites',
    ].map((part) => article.indexOf(part));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((at) => at >= 0)).toBe(true);
  });

  it('declares itself to crawlers and link previews', () => {
    expect(html).toContain(
      '<link rel="canonical" href="https://bitetribe.app/blog/hanoi-street-food" />',
    );
    expect(html).toContain(
      '<meta property="og:image" content="https://img.test/bun-cha.jpg" />',
    );
    expect(html).toContain(
      '<meta name="description" content="Plastic stools everywhere." />',
    );
    expect(html).toContain('"@type":"BlogPosting"');
  });

  it('shows a video as our thumbnail linking to YouTube, loading the no-cookie player only on click', () => {
    expect(html).toContain('src="https://storage.test/thumb.jpg"');
    expect(html).toContain(
      'href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"',
    );
    expect(html).toContain(
      'data-embed="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"',
    );
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('i.ytimg.com');
    expect(html).toContain("closest('a[data-video]')");
  });

  it('carries no script on a post without a video', () => {
    const noVideo = renderBlogPost(
      post({
        blocks: post().blocks.filter((block) => block.type !== 'youtube'),
      }),
      'production',
    );

    expect(noVideo).not.toContain('<script>');
  });

  it('links Bites and the BiteTrail into the app, on QA into the QA app, naming the post', () => {
    expect(html).toContain(
      'href="https://bite-tribe.web.app/s/bite/bite-1?blog_post=hanoi-street-food"',
    );
    expect(html).toContain(
      'href="https://bitetribe.app/bite-trail/trail-1?blog_post=hanoi-street-food"',
    );
    expect(html).toContain(
      'href="https://bitetribe.app/?blog_post=hanoi-street-food"',
    );

    const qa = renderBlogPost(post(), 'qa');
    expect(qa).toContain(
      'href="https://bite-tribe-qa.web.app/s/bite/bite-1?blog_post=hanoi-street-food"',
    );
    expect(qa).toContain(
      'href="https://bite-tribe-qa.web.app/bite-trail/trail-1?blog_post=hanoi-street-food"',
    );
    expect(qa).toContain(
      '<link rel="canonical" href="https://bitetribe.app/blog/hanoi-street-food" />',
    );
    expect(qa).toContain(
      '<a href="https://bite-tribe-qa.web.app/blog">Blog</a>',
    );
    expect(html).toContain('<a href="https://bitetribe.app/blog">Blog</a>');
    expect(appOrigin('production')).toBe('https://bite-tribe.web.app');
  });

  it('escapes every text a creator wrote', () => {
    const hostile = renderBlogPost(
      post({
        title: '<script>alert(1)</script>',
        authorName: '"><img src=x onerror=alert(1)>',
        blocks: [
          { id: 'h', type: 'heading', text: '<b>bold</b>' },
          {
            id: 'b',
            type: 'bite',
            biteId: 'x"><script>',
            name: '</figure><script>',
            place: '<i>',
            imageUrl: 'javascript:alert(1)" onerror="alert(1)',
          },
        ],
      }),
      'production',
    );

    expect(hostile).not.toContain('<script>alert(1)</script>');
    expect(hostile).not.toContain('<img src=x');
    expect(hostile).not.toContain('<b>bold</b>');
    expect(hostile).not.toContain('</figure><script>');
    expect(hostile).not.toContain('" onerror="');
    expect(hostile).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});

describe('renderBlogIndex', () => {
  it('links each post on the stage it is served from, canonical on production', () => {
    const production = renderBlogIndex([post()], 'production');
    const qa = renderBlogIndex([post()], 'qa');

    expect(production).toContain(
      'class="entry" href="https://bitetribe.app/blog/hanoi-street-food"',
    );
    expect(qa).toContain(
      'class="entry" href="https://bite-tribe-qa.web.app/blog/hanoi-street-food"',
    );
    expect(qa).not.toContain('href="https://bitetribe.app/blog/hanoi');
    expect(qa).toContain(
      '<link rel="canonical" href="https://bitetribe.app/blog" />',
    );
  });
});

describe('renderRichText', () => {
  it('renders the allowed formatting and lists', () => {
    expect(
      renderRichText({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'a',
                marks: [{ type: 'bold' }, { type: 'italic' }],
              },
              { type: 'hardBreak' },
              {
                type: 'text',
                text: 'menu',
                marks: [
                  { type: 'link', attrs: { href: 'https://example.test/m' } },
                ],
              },
            ],
          },
          {
            type: 'orderedList',
            attrs: { start: 3 },
            content: [
              {
                type: 'listItem',
                content: [
                  { type: 'paragraph', content: [{ type: 'text', text: 'x' }] },
                ],
              },
            ],
          },
          {
            type: 'bulletList',
            content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }],
          },
        ],
      }),
    ).toBe(
      '<p><strong><em>a</em></strong><br /><a href="https://example.test/m" rel="nofollow ugc noopener" target="_blank">menu</a></p>' +
        '<ol class="list" start="3"><li><p>x</p></li></ol>' +
        '<ul><li><p></p></li></ul>',
    );
  });

  it('drops a link that is not https and any node outside the allowlist', () => {
    expect(
      renderRichText({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'click',
                marks: [
                  { type: 'link', attrs: { href: 'javascript:alert(1)' } },
                ],
              },
              { type: 'image', attrs: { src: 'x' } } as never,
            ],
          },
          { type: 'heading', content: [] } as never,
        ],
      }),
    ).toBe('<p>click</p>');
    expect(renderRichText(undefined)).toBe('');
  });
});

describe('blogDescription', () => {
  it('uses the first text, cut at a word, or says who wrote the post', () => {
    const long = 'word '.repeat(60);
    const withLong = post({
      blocks: [
        {
          id: 't',
          type: 'text',
          doc: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: long }] },
            ],
          },
        },
      ],
    });

    expect(blogDescription(withLong).length).toBeLessThanOrEqual(160);
    expect(blogDescription(withLong)).toMatch(/word…$/);
    expect(blogDescription(post({ blocks: [] }))).toBe(
      'A food story by Lena Travels on BiteTribe.',
    );
  });

  it('reads text inside lists too', () => {
    expect(
      plainTextOf({
        type: 'doc',
        content: [
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Bring cash' }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toBe('Bring cash');
  });
});

describe('blogPostJsonLd', () => {
  it('names the post, its author and its dates', () => {
    expect(blogPostJsonLd(post())).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'Hanoi street food',
      url: 'https://bitetribe.app/blog/hanoi-street-food',
      image: 'https://img.test/bun-cha.jpg',
      author: { '@type': 'Person', name: 'Lena Travels' },
      datePublished: '2026-02-12T12:00:00.000Z',
    });
  });
});
