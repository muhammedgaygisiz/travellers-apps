import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { BlogPostsDataAccessService } from '../blog-posts-data-access.service';

jest.mock('@capacitor-firebase/firestore', () => ({
  FirebaseFirestore: { getCollection: jest.fn() },
}));
jest.mock('@capacitor-firebase/functions', () => ({
  FirebaseFunctions: { callByName: jest.fn() },
}));

const live = (
  slug: string,
  publishedAtTimestamp: number,
  blocks: unknown[] = [],
): { id: string; data: Record<string, unknown> } => ({
  id: slug,
  data: {
    status: 'published',
    slug,
    postId: `post-${slug}`,
    ownerId: 'creator',
    title: `Title ${slug}`,
    authorName: 'Lena',
    blocks,
    biteCount: 1,
    firstPublishedAtTimestamp: 1,
    publishedAtTimestamp,
  },
});

describe(BlogPostsDataAccessService.name, () => {
  let service: BlogPostsDataAccessService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = TestBed.inject(BlogPostsDataAccessService);
  });

  it('lists the live posts newest first, with the first Bite photo', async () => {
    jest.mocked(FirebaseFirestore.getCollection).mockResolvedValue({
      snapshots: [
        live('old', 10),
        live('new', 30, [
          { id: 'h', type: 'heading', text: 'Day 1' },
          {
            id: 'b',
            type: 'bite',
            biteId: 'b',
            name: 'Phở',
            place: 'P',
            imageUrl: 'https://x/pho.jpg',
          },
        ]),
        { id: 'gone', data: null },
      ],
    } as never);

    const rows = await service.listPublished();

    expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: 'publishedBlogPosts',
        compositeFilter: expect.objectContaining({
          queryConstraints: [
            {
              type: 'where',
              fieldPath: 'status',
              opStr: '==',
              value: 'published',
            },
          ],
        }),
      }),
    );
    expect(rows.map((row) => row.slug)).toEqual(['new', 'old']);
    expect(rows[0]).toMatchObject({
      postId: 'post-new',
      imageUrl: 'https://x/pho.jpg',
    });
    expect(rows[1]).not.toHaveProperty('imageUrl');
  });

  it('reads an empty answer as no posts', async () => {
    jest
      .mocked(FirebaseFirestore.getCollection)
      .mockResolvedValue(undefined as never);

    await expect(service.listPublished()).resolves.toEqual([]);
  });

  it('unpublishes through the operator callable', async () => {
    jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
      data: { unpublished: true },
    } as never);

    await expect(service.unpublish('post-1')).resolves.toBe(true);
    expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
      name: 'unpublishBlogPostAsOperator',
      data: { postId: 'post-1' },
    });

    jest
      .mocked(FirebaseFunctions.callByName)
      .mockResolvedValue({ data: undefined } as never);
    await expect(service.unpublish('post-1')).resolves.toBe(false);
  });
});
