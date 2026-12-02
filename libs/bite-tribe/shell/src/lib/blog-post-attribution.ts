import {
  EnvironmentProviders,
  inject,
  provideAppInitializer,
} from '@angular/core';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';

/** The query parameter a blog post puts on every link into the app. */
export const BLOG_POST_PARAM = 'blog_post';

/** A slug `publishBlogPost` could have made; anything else is not ours. */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 60;

export type BlogPostArrival = {
  blog_post: string;
  destination: 'start' | 'bite' | 'bite_trail';
};

/**
 * Reads where a visit came from off the URL it arrived on.
 *
 * Only the three link shapes a blog post produces are recognised: the call to
 * action opens the root, a Bite block `/bite/<id>`, and a BiteTrail block
 * `/bite-trail/<id>`. A hand-edited or foreign value is ignored rather than
 * recorded, so the dimension only ever holds slugs a post could have.
 */
export const readBlogPostArrival = (
  location: Pick<Location, 'pathname' | 'search'>,
): BlogPostArrival | undefined => {
  const slug = new URLSearchParams(location.search).get(BLOG_POST_PARAM);

  if (!slug || slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
    return undefined;
  }

  if (location.pathname === '/' || location.pathname === '') {
    return { blog_post: slug, destination: 'start' };
  }

  if (/^\/bite\/[^/]+\/?$/.test(location.pathname)) {
    return { blog_post: slug, destination: 'bite' };
  }

  if (/^\/bite-trail\/[^/]+\/?$/.test(location.pathname)) {
    return { blog_post: slug, destination: 'bite_trail' };
  }

  return undefined;
};

/**
 * Records the arrival a URL describes, if it describes one. Shared by the web
 * start-up and the app's link handler, as for the city pages: a post links
 * its Bites through `/s/bite/<id>` so that an installed app opens them.
 */
export const logBlogPostArrival = (
  analytics: Pick<AnalyticsService, 'logEvent'>,
  location: Pick<Location, 'pathname' | 'search'>,
): void => {
  const arrival = readBlogPostArrival(location);

  if (arrival) {
    analytics.logEvent(AnalyticsEvent.BlogPostArrived, arrival);
  }
};

/**
 * Records a visit that arrived from a blog post (issue #2399). The `/blog/`
 * pages carry no analytics, cookie or storage, like the city pages, so the
 * attribution is recorded here, at the destination, before the first
 * navigation drops the query string.
 */
export const provideBlogPostAttribution = (): EnvironmentProviders =>
  provideAppInitializer(() => {
    logBlogPostArrival(inject(AnalyticsService), window.location);
  });
