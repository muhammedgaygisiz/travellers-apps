import { onRequest } from 'firebase-functions/https';
import { Bite } from '../shared/model/bite';
import { getFirestore } from 'firebase-admin/firestore';
import { renderShareStub } from '../shared/utils/render-html';
import {
  BITE_TRIBE_ORIGIN,
  linkOrigin,
} from '../shared/utils/bite-tribe-origin';
import { isListableBite } from '../shared/utils/bite-listability';
import { BLOG_SLUG_PATTERN } from '../shared/model/blog-post';
import { BLOG_POST_PARAM } from '../shared/utils/render-blog-post';
import {
  CITY_PAGE_PARAM,
  isCityPageValue,
} from '../shared/utils/render-landing-page';

const db = getFirestore();

/**
 * A city page links its Bites here rather than to `/bite/<id>` so that an
 * installed app opens them (see `renderItem`). Without the app the reader is
 * forwarded on, and the city goes with them so the app can still record
 * `city_page_arrived`. Only a value a city page could have written is
 * forwarded.
 */
const cityPageQuery = (value: unknown): string =>
  isCityPageValue(value) ? `?${CITY_PAGE_PARAM}=${value}` : '';

/**
 * The same for a blog post's Bite blocks (issue #2399): the post's slug goes
 * with the reader so the app can record `blog_post_arrived`. Only a slug a
 * post could have is forwarded.
 */
const blogPostQuery = (value: unknown): string =>
  typeof value === 'string' &&
  value.length <= 60 &&
  BLOG_SLUG_PATTERN.test(value)
    ? `?${BLOG_POST_PARAM}=${value}`
    : '';

export const handleSharedLinkToBite = onRequest(async (req, res) => {
  try {
    // Expected: /s/bite/<id>
    const parts = req.path.split('/').filter(Boolean); // ["s", "bite", "<id>"]
    if (parts.length < 3 || parts[0] !== 's' || parts[1] !== 'bite') {
      res.status(404).send('Not Found');
      return;
    }

    const biteId = parts[2];
    const snap = await db.doc(`/bites/${biteId}`).get();
    const bite = snap.exists ? ((snap.data() ?? {}) as Bite) : undefined;

    // A Bite whose photo never arrived is answered exactly like one that does
    // not exist: no title, no image, nothing that says an id is real. The link
    // has no signed-in reader, so there is no creator to exempt
    // (GitHub issue #1717).
    if (!bite || !isListableBite(bite)) {
      res.status(404).send('Not Found');
      return;
    }

    // ---- SANITIZE: expose only fields that are ok to be public ----
    const name = bite.name ?? 'A Bite';
    const restaurant = bite.place ?? '';
    const price = bite.price ?? undefined;
    const currency = bite.currency ?? undefined;
    const rating = bite.rating ?? undefined;

    const title = restaurant ? `${name} @ ${restaurant}` : name;

    const descParts = [];
    if (price) {
      descParts.push(`${currency} ${price}`);
    }

    if (rating) {
      descParts.push(`⭐️ ${rating}`);
    }

    const description = descParts.length
      ? descParts.join(' · ')
      : 'Shared from BiteTribe';

    const imageUrl = bite.imagePath;

    // Both built from the canonical host (GitHub issue #345). A share page
    // reached on `bite-tribe.web.app` therefore declares its canonical on
    // `bitetribe.app` and hands the reader on to it, which is what issue #1454
    // wanted and could not do while the verified App Link host was the other
    // one. The function still answers on every host it always did.
    const canonicalUrl = `${BITE_TRIBE_ORIGIN}/s/bite/${encodeURIComponent(biteId)}`;
    // The canonical URL stays production so QA is never indexed; the reader
    // is sent on to the site they are on, QA on QA (issue #2304).
    const redirectUrl = `${linkOrigin()}/bite/${encodeURIComponent(biteId)}${cityPageQuery(req.query?.[CITY_PAGE_PARAM]) || blogPostQuery(req.query?.[BLOG_POST_PARAM])}`;

    res.status(200).send(
      renderShareStub({
        title,
        description,
        imageUrl,
        canonicalUrl,
        redirectUrl,
      }),
    );
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});
