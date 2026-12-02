import { TestBed } from '@angular/core/testing';
import { ApplicationInitStatus } from '@angular/core';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import {
  provideBlogPostAttribution,
  readBlogPostArrival,
} from '../blog-post-attribution';

const at = (
  pathname: string,
  search: string,
): { pathname: string; search: string } => ({ pathname, search });

describe(readBlogPostArrival.name, () => {
  it.each([
    ['the call to action', '/', 'start'],
    ['a Bite block', '/bite/abc123', 'bite'],
    ['a BiteTrail block', '/bite-trail/trail-1', 'bite_trail'],
  ])('reads %s', (_case, pathname, destination) => {
    expect(readBlogPostArrival(at(pathname, '?blog_post=hanoi-2'))).toEqual({
      blog_post: 'hanoi-2',
      destination,
    });
  });

  it.each([
    ['no parameter', at('/', '')],
    ['an empty slug', at('/', '?blog_post=')],
    ['a slug publish would never make', at('/', '?blog_post=Hanoi%20Food')],
    ['an over-long slug', at('/', `?blog_post=${'a'.repeat(61)}`)],
    ['a path no post links to', at('/home', '?blog_post=hanoi')],
    ['a BiteTrail sub-route', at('/bite-trail/t/edit', '?blog_post=hanoi')],
  ])('ignores %s', (_case, location) => {
    expect(readBlogPostArrival(location)).toBeUndefined();
  });
});

describe(provideBlogPostAttribution.name, () => {
  const logEvent = jest.fn();

  const startAt = async (url: string): Promise<void> => {
    window.history.replaceState({}, '', url);
    TestBed.configureTestingModule({
      providers: [
        { provide: AnalyticsService, useValue: { logEvent } },
        provideBlogPostAttribution(),
      ],
    });

    await TestBed.inject(ApplicationInitStatus).donePromise;
  };

  afterEach(() => {
    logEvent.mockReset();
    window.history.replaceState({}, '', '/');
  });

  it('records an arrival from a blog post at start-up', async () => {
    await startAt('/bite-trail/trail-1?blog_post=hanoi');

    expect(logEvent).toHaveBeenCalledWith(AnalyticsEvent.BlogPostArrived, {
      blog_post: 'hanoi',
      destination: 'bite_trail',
    });
  });

  it('records nothing for an ordinary start-up', async () => {
    await startAt('/home');

    expect(logEvent).not.toHaveBeenCalled();
  });
});
