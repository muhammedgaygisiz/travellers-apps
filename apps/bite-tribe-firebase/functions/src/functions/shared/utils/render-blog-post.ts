import {
  isAllowedBlogLink,
  PublishedBlogBlock,
  PublishedBlogPost,
  RichTextBlockNode,
  RichTextDoc,
  RichTextInline,
  youTubeEmbedUrl,
  youTubeWatchUrl,
} from '../model/blog-post';
import {
  APP_LINK_ORIGIN,
  BITE_TRIBE_ORIGIN,
  QA_ORIGIN,
} from './bite-tribe-origin';
import { DeploymentStage, resolveDeploymentStage } from './deployment-stage';
import { escapeHtml, renderSocialMeta } from './render-html';
import {
  PAGE_HEADER,
  renderCallToActionTo,
  renderJsonLd,
  STYLE,
} from './render-landing-page';

/**
 * A creator's published blog post as a page at `/blog/<slug>` (epic #2393,
 * issue #2397), and `/blog` listing them all.
 *
 * Built like the city pages (`render-landing-page.ts`): one HTML response with
 * inline CSS, the same header, footer and store links, everything a crawler
 * needs in the response. It renders the public copy `publishBlogPost` wrote,
 * never the draft, and escapes every text it was given.
 *
 * Unlike a city page it carries one small inline script: a video is our copy
 * of its thumbnail linking to YouTube, and a click swaps the link for the
 * `youtube-nocookie.com` player. Nothing reaches YouTube before that click
 * (decided 1 December 2026), and with JavaScript off the link still opens the
 * video on YouTube.
 */

type Published = Extract<PublishedBlogPost, { status: 'published' }>;

/** `/blog`, the list of every published post. */
export const BLOG_INDEX_URL = `${BITE_TRIBE_ORIGIN}/blog`;

/** `/blog/<slug>` on the canonical host, never `bite-tribe.web.app`. */
export const blogPostUrl = (post: Pick<Published, 'slug'>): string =>
  `${BITE_TRIBE_ORIGIN}/blog/${encodeURIComponent(post.slug)}`;

/**
 * The blog's own pages as a reader follows them: on QA the QA site, so the
 * index and the footer never send a QA reader into production. Canonical
 * URLs, the sitemap and structured data keep {@link blogPostUrl}.
 */
const siteOrigin = (stage: DeploymentStage): string =>
  stage === 'qa' ? QA_ORIGIN : BITE_TRIBE_ORIGIN;

/**
 * Where links into the app point. On QA the QA app, so a demo there never
 * sends a reader into production. Elsewhere the share host, the one an
 * installed app is handed links from, as on the city pages.
 */
export const appOrigin = (
  stage: DeploymentStage = resolveDeploymentStage(),
): string => (stage === 'qa' ? QA_ORIGIN : APP_LINK_ORIGIN);

const BLOG_STYLE = `
  .post { max-width:680px; margin:0 auto; }
  .post h1 { margin-top:4px; }
  .author { display:flex; align-items:center; gap:12px; margin:0 0 24px; }
  .author img { width:40px; height:40px; border-radius:50%; object-fit:cover; background:var(--card); }
  .author .name { font-weight:600; display:block; }
  .author .meta { color:var(--muted); font-size:14px; }
  .post h2 { font-size:22px; margin:32px 0 8px; }
  .post p { margin:0 0 16px; }
  .post ul, .post ol.list { list-style:revert; display:block; padding-left:24px; margin:0 0 16px; }
  .post ul li, .post ol.list li { min-width:0; }
  .post a { text-decoration:underline; }
  .bite, .trail, .video { margin:0 0 24px; border:1px solid var(--line); border-radius:12px; overflow:hidden; }
  .bite a { display:block; text-decoration:none; }
  .bite img { width:100%; height:auto; aspect-ratio:4/3; object-fit:cover; display:block; background:var(--card); }
  .bite .caption { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 14px; }
  .bite .caption strong { display:block; }
  .bite .caption .loc { margin:0; }
  .bite .open { color:var(--muted); font-size:14px; white-space:nowrap; }
  .video { position:relative; border:none; }
  .video a { display:block; position:relative; }
  .video img { width:100%; aspect-ratio:16/9; object-fit:cover; display:block; background:#000; }
  .video .play { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:68px; height:48px; border-radius:12px; background:#ff0000; color:#fff; display:flex; align-items:center; justify-content:center; font-size:22px; }
  .video iframe { width:100%; aspect-ratio:16/9; border:0; display:block; }
  .video figcaption { color:var(--muted); font-size:13px; padding-top:6px; }
  .trail { display:flex; align-items:center; gap:14px; padding:12px; border-color:#e8590c; }
  .trail img { width:72px; height:72px; border-radius:8px; object-fit:cover; flex:none; background:var(--card); }
  .trail .text { flex:1; min-width:0; }
  .trail .kicker { color:var(--muted); font-size:13px; display:block; }
  .trail .follow { flex:none; text-decoration:none; font-weight:600; padding:8px 14px; border-radius:8px; background:#e8590c; color:#fff; }
  .posts-list { list-style:none; padding:0; margin:0 0 32px; display:grid; gap:24px; }
  .posts-list img { width:100%; height:auto; aspect-ratio:4/3; object-fit:cover; border-radius:12px; display:block; background:var(--card); }
  .posts-list h2 { margin:10px 0 0; font-size:20px; }
  @media (min-width:720px) { .posts-list { grid-template-columns:repeat(2,minmax(0,1fr)); } }
`;

/** The footer of the blog pages: the city pages' links, with the blog. */
const blogFooter = (stage: DeploymentStage): string => `<footer>
    <a href="${siteOrigin(stage)}/blog">Blog</a>
    <a href="${BITE_TRIBE_ORIGIN}/eat">All cities</a>
    <a href="${BITE_TRIBE_ORIGIN}/support">Support</a>
    <a href="${BITE_TRIBE_ORIGIN}/privacy">Privacy</a>
    <a href="${BITE_TRIBE_ORIGIN}/imprint">Imprint</a>
  </footer>`;

/**
 * Swaps a video's link for the no-cookie player on click. Plain ES5 so any
 * browser runs it; the page has no other script.
 */
const VIDEO_SCRIPT = `
document.addEventListener('click', function (event) {
  var link = event.target.closest && event.target.closest('a[data-video]');
  if (!link) { return; }
  event.preventDefault();
  var frame = document.createElement('iframe');
  frame.src = link.getAttribute('data-embed');
  frame.title = link.getAttribute('aria-label') || 'YouTube video';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture';
  frame.allowFullscreen = true;
  link.parentNode.replaceChild(frame, link);
});`;

const renderInline = (nodes: RichTextInline[] | undefined): string =>
  (nodes ?? [])
    .map((node) => {
      if (node.type === 'hardBreak') {
        return '<br />';
      }

      if (node.type !== 'text' || typeof node.text !== 'string') {
        return '';
      }

      const marks = node.marks ?? [];
      let html = escapeHtml(node.text);

      if (marks.some((mark) => mark.type === 'italic')) {
        html = `<em>${html}</em>`;
      }

      if (marks.some((mark) => mark.type === 'bold')) {
        html = `<strong>${html}</strong>`;
      }

      const link = marks.find((mark) => mark.type === 'link');
      const href = link?.type === 'link' ? link.attrs?.href : undefined;

      return isAllowedBlogLink(href)
        ? `<a href="${escapeHtml(href)}" rel="nofollow ugc noopener" target="_blank">${html}</a>`
        : html;
    })
    .join('');

const renderNodes = (nodes: RichTextBlockNode[] | undefined): string =>
  (nodes ?? [])
    .map((node) => {
      const items = (): string =>
        (node.type === 'bulletList' || node.type === 'orderedList'
          ? node.content
          : []
        )
          .map((item) => `<li>${renderNodes(item.content)}</li>`)
          .join('');

      switch (node.type) {
        case 'paragraph':
          return `<p>${renderInline(node.content)}</p>`;
        case 'bulletList':
          return `<ul>${items()}</ul>`;
        case 'orderedList': {
          const start = node.attrs?.start;
          const startAttr =
            typeof start === 'number' && Number.isInteger(start) && start > 1
              ? ` start="${start}"`
              : '';

          return `<ol class="list"${startAttr}>${items()}</ol>`;
        }
        default:
          // Anything outside the allowlist is dropped, never rendered.
          return '';
      }
    })
    .join('');

/**
 * A text block, built node by node from the allowlisted JSON. A node or mark
 * outside the allowlist is dropped, a link that is not `https` keeps its text
 * and loses its link, and all text is escaped.
 */
export const renderRichText = (doc: RichTextDoc | undefined): string =>
  renderNodes(doc?.content);

/** The first paragraph's text, for the description a crawler shows. */
export const plainTextOf = (doc: RichTextDoc | undefined): string => {
  const words: string[] = [];
  const walk = (nodes: RichTextBlockNode[] | undefined): void =>
    (nodes ?? []).forEach((node) => {
      if (node.type === 'paragraph') {
        (node.content ?? []).forEach((inline) => {
          words.push(inline.type === 'text' ? inline.text : ' ');
        });
        words.push(' ');
      } else if (node.type === 'bulletList' || node.type === 'orderedList') {
        node.content.forEach((item) => walk(item.content));
      }
    });

  walk(doc?.content);

  return words.join('').replace(/\s+/g, ' ').trim();
};

const DESCRIPTION_LENGTH = 160;

export const blogDescription = (post: Published): string => {
  const firstText = post.blocks.find((block) => block.type === 'text');
  const text =
    firstText?.type === 'text' ? plainTextOf(firstText.doc) : undefined;

  if (!text) {
    return `A food story by ${post.authorName || 'a BiteTribe creator'} on BiteTribe.`;
  }

  return text.length <= DESCRIPTION_LENGTH
    ? text
    : `${text.slice(0, DESCRIPTION_LENGTH - 1).replace(/\s+\S*$/, '')}…`;
};

/** The first Bite's photo: the share preview's image. */
const coverImage = (post: Published): string | undefined => {
  const bite = post.blocks.find((block) => block.type === 'bite');

  return bite?.type === 'bite' ? bite.imageUrl : undefined;
};

/** Where the post's food was eaten, from its first Bite with a city. */
const placeOf = (post: Published): string | undefined => {
  const bite = post.blocks.find(
    (block) => block.type === 'bite' && block.locality,
  );

  return bite?.type === 'bite' ? bite.locality : undefined;
};

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const biteCountLabel = (count: number): string =>
  count === 1 ? '1 Bite' : `${count} Bites`;

/** The query parameter every link into the app carries (issue #2399). */
export const BLOG_POST_PARAM = 'blog_post';

/**
 * Names the post a link into the app came from, so the app can record
 * `blog_post_arrived`. The page itself carries no analytics, cookie or
 * storage, as the city pages (epic #2393).
 */
export const fromBlogPost = (href: string, slug: string): string =>
  `${href}?${BLOG_POST_PARAM}=${encodeURIComponent(slug)}`;

const renderBlock =
  (stage: DeploymentStage, slug: string) =>
  (block: PublishedBlogBlock, index: number): string => {
    switch (block.type) {
      case 'heading':
        return `<h2>${escapeHtml(block.text)}</h2>`;
      case 'text':
        return renderRichText(block.doc);
      case 'bite': {
        const href = fromBlogPost(
          `${appOrigin(stage)}/s/bite/${encodeURIComponent(block.biteId)}`,
          slug,
        );
        const location = [block.place, block.locality]
          .filter(Boolean)
          .join(' · ');

        return `<figure class="bite">
      <a href="${escapeHtml(href)}">
        <img src="${escapeHtml(block.imageUrl)}" alt="${escapeHtml(
          [block.name, block.place && `at ${block.place}`]
            .filter(Boolean)
            .join(' '),
        )}" loading="${index < 3 ? 'eager' : 'lazy'}" width="800" height="600" />
        <figcaption class="caption">
          <span><strong>${escapeHtml(block.name)}</strong><span class="loc">${escapeHtml(location)}</span></span>
          <span class="open">Open in BiteTribe →</span>
        </figcaption>
      </a>
    </figure>`;
      }
      case 'youtube': {
        const watch = youTubeWatchUrl(block.videoId);
        const picture = block.thumbnailUrl
          ? `<img src="${escapeHtml(block.thumbnailUrl)}" alt="" loading="lazy" width="1280" height="720" />`
          : '';

        return `<figure class="video">
      <a href="${escapeHtml(watch)}" rel="noopener" target="_blank" data-video="${escapeHtml(block.videoId)}" data-embed="${escapeHtml(youTubeEmbedUrl(block.videoId))}" aria-label="Play the video">${picture}<span class="play" aria-hidden="true">▶</span></a>
      <figcaption>Plays from YouTube when you click.</figcaption>
    </figure>`;
      }
      case 'biteTrail': {
        const href = fromBlogPost(
          `${siteOrigin(stage)}/bite-trail/${encodeURIComponent(block.biteTrailId)}`,
          slug,
        );
        const picture = block.imageUrl
          ? `<img src="${escapeHtml(block.imageUrl)}" alt="" loading="lazy" width="72" height="72" />`
          : '';
        const price =
          block.price > 0 && block.currency
            ? ` · ${escapeHtml(`${block.price} ${block.currency}`)}`
            : ' · free';

        return `<aside class="trail">
      ${picture}
      <div class="text">
        <span class="kicker">BiteTrail</span>
        <strong>${escapeHtml(block.name)}</strong>
        <span class="loc">${biteCountLabel(block.biteCount)}${price}</span>
      </div>
      <a class="follow" href="${escapeHtml(href)}">Follow this trail</a>
    </aside>`;
      }
      default:
        return '';
    }
  };

/** Structured data for the post: a `BlogPosting` search engines understand. */
export const blogPostJsonLd = (post: Published): object => ({
  '@context': 'https://schema.org',
  '@type': 'BlogPosting',
  headline: post.title,
  description: blogDescription(post),
  url: blogPostUrl(post),
  datePublished: new Date(post.firstPublishedAtTimestamp).toISOString(),
  dateModified: new Date(post.publishedAtTimestamp).toISOString(),
  ...(coverImage(post) ? { image: coverImage(post) } : {}),
  author: { '@type': 'Person', name: post.authorName || 'BiteTribe creator' },
  publisher: { '@type': 'Organization', name: 'BiteTribe' },
});

const renderDocument = (
  head: string,
  body: string,
  withVideoScript: boolean,
  stage: DeploymentStage,
): string => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta property="og:site_name" content="BiteTribe" />
  ${head}
  <style>${STYLE}${BLOG_STYLE}</style>
</head>
<body>
  ${PAGE_HEADER}
  ${body}
  ${blogFooter(stage)}${withVideoScript ? `\n  <script>${VIDEO_SCRIPT}</script>` : ''}
</body>
</html>`;

export const renderBlogPost = (
  post: Published,
  stage: DeploymentStage = resolveDeploymentStage(),
): string => {
  const description = blogDescription(post);
  const eyebrow = ['Blog', placeOf(post)].filter(Boolean).join(' · ');
  const meta = [
    formatDate(post.firstPublishedAtTimestamp),
    biteCountLabel(post.biteCount),
  ].join(' · ');
  const avatar = post.authorPhotoUrl
    ? `<img src="${escapeHtml(post.authorPhotoUrl)}" alt="" width="40" height="40" />`
    : '';
  const hasVideo = post.blocks.some((block) => block.type === 'youtube');

  return renderDocument(
    `<meta name="description" content="${escapeHtml(description)}" />
  ${renderSocialMeta({
    title: post.title,
    description,
    imageUrl: coverImage(post),
    canonicalUrl: blogPostUrl(post),
  })}
  <script type="application/ld+json">${renderJsonLd(blogPostJsonLd(post))}</script>`,
    `<main>
    <article class="post">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h1>${escapeHtml(post.title)}</h1>
      <div class="author">${avatar}<span><span class="name">${escapeHtml(post.authorName)}</span><span class="meta">${escapeHtml(meta)}</span></span></div>
      ${post.blocks.map(renderBlock(stage, post.slug)).join('\n      ')}
    </article>
    ${renderCallToActionTo(fromBlogPost(`${siteOrigin(stage)}/`, post.slug))}
  </main>`,
    hasVideo,
    stage,
  );
};

/** `/blog`: every published post, newest first. */
export const renderBlogIndex = (
  posts: Published[],
  stage: DeploymentStage = resolveDeploymentStage(),
): string => {
  const entries = posts
    .map((post) => {
      const cover = coverImage(post);

      return `<li>
        <a class="entry" href="${escapeHtml(`${siteOrigin(stage)}/blog/${encodeURIComponent(post.slug)}`)}">
          ${cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" width="800" height="600" />` : ''}
          <h2>${escapeHtml(post.title)}</h2>
          <p class="loc">${escapeHtml([post.authorName, formatDate(post.firstPublishedAtTimestamp)].filter(Boolean).join(' · '))}</p>
        </a>
      </li>`;
    })
    .join('');

  return renderDocument(
    `<meta name="description" content="Food stories from BiteTribe creators: trips told through the dishes they ate." />
  ${renderSocialMeta({
    title: 'Blog · BiteTribe',
    description:
      'Food stories from BiteTribe creators: trips told through the dishes they ate.',
    imageUrl: posts.map(coverImage).find(Boolean),
    canonicalUrl: BLOG_INDEX_URL,
  })}`,
    `<main>
    <p class="eyebrow">BiteTribe</p>
    <h1>Blog</h1>
    <ul class="posts-list">${entries}</ul>
  </main>`,
    false,
    stage,
  );
};

/** The published posts as a sitemap, at `/blog/sitemap.xml`. */
export const renderBlogSitemap = (posts: Published[]): string => {
  const day = (timestamp: number): string =>
    new Date(timestamp).toISOString().slice(0, 10);
  const newest = posts
    .map((post) => post.publishedAtTimestamp)
    .sort()
    .pop();
  const index = posts.length
    ? `  <url>
    <loc>${escapeHtml(BLOG_INDEX_URL)}</loc>${newest ? `\n    <lastmod>${day(newest)}</lastmod>` : ''}
  </url>\n`
    : '';
  const urls = posts
    .map((post) => {
      const images = [
        ...new Set(
          post.blocks.flatMap((block) =>
            block.type === 'bite' ? [block.imageUrl] : [],
          ),
        ),
      ]
        .map(
          (url) => `
    <image:image>
      <image:loc>${escapeHtml(url)}</image:loc>
    </image:image>`,
        )
        .join('');

      return `  <url>
    <loc>${escapeHtml(blogPostUrl(post))}</loc>
    <lastmod>${day(post.publishedAtTimestamp)}</lastmod>${images}
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${index}${urls}
</urlset>
`;
};
