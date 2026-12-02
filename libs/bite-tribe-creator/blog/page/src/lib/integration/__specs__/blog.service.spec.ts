import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { LoadingController, NavController } from '@ionic/angular/standalone';
import { TranslocoService } from '@jsverse/transloco';
import { BlogDataAccessService } from 'bite-tribe-creator/blog-data-access';
import type { BlogPost } from 'model';
import { AnalyticsService } from 'ta-firestore';
import { ToastService } from 'toast';
import { BlogService } from '../blog.service';

jest.mock('bite-tribe-creator/blog-data-access', () => ({
  BlogDataAccessService: class BlogDataAccessService {},
}));

const post = (over: Partial<BlogPost> = {}): BlogPost => ({
  id: 'p1',
  ownerId: 'me',
  tripId: 't1',
  title: 'Hanoi',
  blocks: [{ id: 'b', type: 'bite', biteId: 'bite-1' }],
  updatedAtTimestamp: 1,
  ...over,
});

describe(BlogService.name, () => {
  const dataAccess = {
    isAuthenticated: signal(true),
    loadMyPosts: jest.fn(),
    loadMyTrips: jest.fn(),
    loadBites: jest.fn(),
    loadTripsWithBites: jest.fn(),
    loadPost: jest.fn(),
    loadTripBites: jest.fn(),
    loadOwnProfile: jest.fn(),
    loadMyBiteTrails: jest.fn(),
    createPost: jest.fn(),
    savePost: jest.fn(),
    publishPost: jest.fn(),
    unpublishPost: jest.fn(),
    deletePost: jest.fn(),
    logout: jest.fn(),
  };
  const navController = { navigateForward: jest.fn(), navigateRoot: jest.fn() };
  const toast = { present: jest.fn() };
  const analytics = { logEvent: jest.fn() };
  const loading = { present: jest.fn(), dismiss: jest.fn() };
  let service: BlogService;

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: BlogDataAccessService, useValue: dataAccess },
        { provide: NavController, useValue: navController },
        { provide: ToastService, useValue: toast },
        { provide: AnalyticsService, useValue: analytics },
        {
          provide: TranslocoService,
          useValue: { translate: (k: string): string => k },
        },
        {
          provide: LoadingController,
          useValue: { create: jest.fn(async () => loading) },
        },
      ],
    });
    service = TestBed.inject(BlogService);
  });

  it('lists posts with their trip, status and first Bite photo', async () => {
    dataAccess.loadMyPosts.mockResolvedValue([
      post(),
      post({
        id: 'p2',
        blocks: [],
        slug: 'kept',
        publishedAtTimestamp: 2,
        publishedVersionTimestamp: 1,
      }),
    ]);
    dataAccess.loadMyTrips.mockResolvedValue([
      { id: 't1', title: 'Southeast Asia' },
    ]);
    dataAccess.loadBites.mockResolvedValue([
      { id: 'bite-1', imagePath: 'b.jpg' },
    ]);

    await service.loadPosts();

    expect(service.posts()).toEqual([
      {
        id: 'p1',
        title: 'Hanoi',
        tripTitle: 'Southeast Asia',
        status: 'draft',
        live: false,
        imageUrl: 'b.jpg',
      },
      {
        id: 'p2',
        title: 'Hanoi',
        tripTitle: 'Southeast Asia',
        status: 'published',
        live: true,
        slug: 'kept',
      },
    ]);
  });

  it('counts each trip’s Bites and posts for the picker', async () => {
    dataAccess.loadTripsWithBites.mockResolvedValue([
      {
        trip: { id: 't1', title: 'SEA', startDate: '2026-01-02' },
        bites: [{}, {}],
      },
    ]);
    dataAccess.loadMyPosts.mockResolvedValue([post(), post({ id: 'p2' })]);

    await service.loadTrips();

    expect(service.trips()).toEqual([
      {
        tripId: 't1',
        title: 'SEA',
        startDate: '2026-01-02',
        biteCount: 2,
        postCount: 2,
      },
    ]);
    expect(service.tripsLoading()).toBe(false);
  });

  it('starts a post titled after the trip and opens it', async () => {
    service.trips.set([
      {
        tripId: 't1',
        title: 'SEA',
        startDate: 'x',
        biteCount: 1,
        postCount: 0,
      },
    ]);
    dataAccess.createPost.mockResolvedValue('new-post');

    await service.startPost('t1');

    expect(dataAccess.createPost).toHaveBeenCalledWith('t1', 'SEA');
    expect(navController.navigateForward).toHaveBeenCalledWith(
      ['blog', 'new-post'],
      { replaceUrl: true },
    );
  });

  it('opens a post with its trip, Bites and author', async () => {
    dataAccess.loadPost.mockResolvedValue(post());
    dataAccess.loadMyTrips.mockResolvedValue([{ id: 't1', title: 'SEA' }]);
    dataAccess.loadOwnProfile.mockResolvedValue({ displayName: 'Lena' });
    dataAccess.loadMyBiteTrails.mockResolvedValue([{ id: 'trail-1' }]);
    dataAccess.loadTripBites.mockResolvedValue([{ id: 'bite-1' }]);

    await service.openEditor('p1');

    expect(service.post()).toEqual(post());
    expect(service.trip()).toEqual({ id: 't1', title: 'SEA' });
    expect(service.tripBites()).toEqual([{ id: 'bite-1' }]);
    expect(service.author()).toEqual({ displayName: 'Lena' });
    expect(service.biteTrails()).toEqual([{ id: 'trail-1' }]);
  });

  it('says a post is missing rather than opening another account’s', async () => {
    dataAccess.loadPost.mockResolvedValue(undefined);

    await service.openEditor('theirs');

    expect(service.postMissing()).toBe(true);
    expect(service.post()).toBeUndefined();
  });

  it('saves, then publishes and marks the post live', async () => {
    service.post.set(post());
    dataAccess.savePost.mockResolvedValue(7);
    dataAccess.publishPost.mockResolvedValue('hanoi');
    const edit = { title: 'Hanoi!', blocks: post().blocks };

    await service.publish(edit);

    expect(dataAccess.savePost).toHaveBeenCalledWith('p1', edit);
    expect(service.post()).toMatchObject({
      title: 'Hanoi!',
      slug: 'hanoi',
      updatedAtTimestamp: 7,
      publishedVersionTimestamp: 7,
      publishedAtTimestamp: expect.any(Number),
    });
    expect(toast.present).toHaveBeenLastCalledWith({
      messageKey: 'blog-post-published',
      outcome: 'success',
    });
    expect(loading.dismiss).toHaveBeenCalled();
    expect(analytics.logEvent).toHaveBeenCalledWith('blog_post_publish', {
      blog_post: 'hanoi',
      first_publish: true,
    });
  });

  it('tells a republish from a first publish', async () => {
    service.post.set(post({ firstPublishedAtTimestamp: 1 }));
    dataAccess.savePost.mockResolvedValue(7);
    dataAccess.publishPost.mockResolvedValue('hanoi');

    await service.publish({ title: 'Hanoi', blocks: post().blocks });

    expect(analytics.logEvent).toHaveBeenCalledWith('blog_post_publish', {
      blog_post: 'hanoi',
      first_publish: false,
    });
  });

  it.each([
    ['no-bite', 'blog-post-needs-a-bite'],
    ['video-not-embeddable', 'blog-video-not-embeddable'],
    ['video-unavailable', 'blog-video-unavailable'],
    ['invalid-post', 'blog-post-invalid'],
    ['something-new', 'something-went-wrong-please-try-again'],
    [undefined, 'something-went-wrong-please-try-again'],
  ])('explains a publish refused for %s', async (reason, messageKey) => {
    service.post.set(post());
    dataAccess.savePost.mockResolvedValue(7);
    dataAccess.publishPost.mockRejectedValue({
      code: 'functions/failed-precondition',
      details: reason ? { reason } : undefined,
    });

    await service.publish({ title: 'Hanoi', blocks: [] });

    expect(toast.present).toHaveBeenLastCalledWith({
      messageKey,
      outcome: 'failure',
    });
    expect(service.busy()).toBe(false);
    expect(analytics.logEvent).not.toHaveBeenCalled();
  });

  it('unpublishes and keeps the draft', async () => {
    service.post.set(
      post({
        slug: 's',
        publishedAtTimestamp: 2,
        publishedVersionTimestamp: 1,
      }),
    );

    await service.unpublish();

    expect(dataAccess.unpublishPost).toHaveBeenCalledWith('p1');
    expect(service.post()?.publishedAtTimestamp).toBeUndefined();
    expect(service.post()?.slug).toBe('s');
    expect(analytics.logEvent).toHaveBeenCalledWith('blog_post_unpublish', {
      blog_post: 's',
    });
  });

  it('removes a deleted post from the list, and keeps it when the delete fails', async () => {
    service.posts.set([
      { id: 'p1', title: 'x', tripTitle: '', status: 'draft', live: false },
    ]);
    dataAccess.deletePost.mockRejectedValueOnce(new Error('no'));

    await service.deletePost('p1');
    expect(service.posts()).toHaveLength(1);

    await service.deletePost('p1');
    expect(service.posts()).toHaveLength(0);
  });

  it('switches sections as root pages', () => {
    service.goToSection('bite-trails');
    service.newPost();
    service.editPost('p1');

    expect(navController.navigateRoot).toHaveBeenCalledWith(['bite-trails']);
    expect(navController.navigateForward).toHaveBeenCalledWith(['blog', 'new']);
    expect(navController.navigateForward).toHaveBeenCalledWith(['blog', 'p1']);
  });
});
