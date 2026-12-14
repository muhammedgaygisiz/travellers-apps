import { TestBed } from '@angular/core/testing';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { ToastService } from 'toast';
import {
  AdminBlogPost,
  BlogPostsDataAccessService,
} from 'bite-tribe-admin/blog-posts-data-access';
import { BlogPostsService } from '../blog-posts.service';
import type { Mock } from 'vitest';

const post = (postId: string): AdminBlogPost => ({
  postId,
  slug: `slug-${postId}`,
  title: `Post ${postId}`,
  authorName: 'Lena',
  ownerId: 'lena',
  publishedAtTimestamp: 1,
});

describe(BlogPostsService.name, () => {
  let service: BlogPostsService;
  let dataAccess: { listPublished: Mock; unpublish: Mock };
  let present: Mock;
  let logout: Mock;

  beforeEach(() => {
    dataAccess = {
      listPublished: vi.fn().mockResolvedValue([post('a'), post('b')]),
      unpublish: vi.fn().mockResolvedValue(true),
    };
    present = vi.fn().mockResolvedValue(undefined);
    logout = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    TestBed.configureTestingModule({
      providers: [
        { provide: BlogPostsDataAccessService, useValue: dataAccess },
        { provide: BiteTribeStoreService, useValue: { logout } },
        { provide: ToastService, useValue: { present } },
      ],
    });
    service = TestBed.inject(BlogPostsService);
  });

  afterEach(() => vi.restoreAllMocks());

  it('loads the live posts', async () => {
    await service.load();

    expect(service.posts().map((row) => row.postId)).toEqual(['a', 'b']);
    expect(service.loading()).toBe(false);
    expect(service.loadFailed()).toBe(false);
  });

  it('says the list failed rather than showing it empty', async () => {
    dataAccess.listPublished.mockRejectedValue(new Error('offline'));

    await service.load();

    expect(service.loadFailed()).toBe(true);
    expect(service.posts()).toEqual([]);
  });

  it('takes a post offline, drops it from the list and says so', async () => {
    await service.load();

    await service.unpublish(post('a'));

    expect(dataAccess.unpublish).toHaveBeenCalledWith('a');
    expect(service.posts().map((row) => row.postId)).toEqual(['b']);
    expect(service.unpublishing()).toBeUndefined();
    expect(present).toHaveBeenCalledWith({
      messageKey: 'admin-blog-unpublished',
      outcome: 'success',
    });
  });

  it('keeps the post listed when the call fails', async () => {
    await service.load();
    dataAccess.unpublish.mockRejectedValue(new Error('denied'));

    await service.unpublish(post('a'));

    expect(service.posts()).toHaveLength(2);
    expect(present).toHaveBeenCalledWith({
      messageKey: 'admin-blog-unpublish-failed',
      outcome: 'failure',
    });
  });

  it('ignores a second Unpublish while one is under way', async () => {
    let finish: (value: boolean) => void = () => undefined;
    dataAccess.unpublish.mockReturnValue(
      new Promise<boolean>((resolve) => (finish = resolve)),
    );

    const first = service.unpublish(post('a'));
    await service.unpublish(post('b'));
    finish(true);
    await first;

    expect(dataAccess.unpublish).toHaveBeenCalledTimes(1);
  });

  it('builds the public page address and signs out', () => {
    expect(service.pageUrl('hanoi street')).toMatch(/\/blog\/hanoi%20street$/);

    service.logout();
    expect(logout).toHaveBeenCalled();
  });
});
