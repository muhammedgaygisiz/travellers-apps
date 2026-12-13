import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { TripApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { AuthService } from 'ta-firestore';
import { BlogDataAccessService } from '../blog-data-access.service';

jest.mock('@capacitor-firebase/firestore');
jest.mock('@capacitor-firebase/functions', () => ({
  FirebaseFunctions: { callByName: jest.fn() },
}));
jest.mock('bite-tribe/api', () => ({
  TripApiService: class TripApiService {},
}));
jest.mock('bite-tribe/store', () => ({
  BiteTribeStoreService: class BiteTribeStoreService {},
}));
jest.mock('ta-firestore', () => ({ AuthService: class AuthService {} }));

const UID = 'creator-uid';

describe(BlogDataAccessService.name, () => {
  const auth = { getUser: jest.fn(() => ({ uid: UID })) };
  const tripApi = { loadMyTrips: jest.fn(), loadTripBites: jest.fn() };
  const store = { isAuthenticated: signal(true), logout: jest.fn() };
  let service: BlogDataAccessService;

  beforeEach(() => {
    jest.clearAllMocks();
    auth.getUser.mockReturnValue({ uid: UID });
    TestBed.configureTestingModule({
      providers: [
        BlogDataAccessService,
        { provide: AuthService, useValue: auth },
        { provide: TripApiService, useValue: tripApi },
        { provide: BiteTribeStoreService, useValue: store },
      ],
    });
    service = TestBed.inject(BlogDataAccessService);
  });

  it("loads the account's own posts, newest edit first", async () => {
    jest.mocked(FirebaseFirestore.getCollection).mockResolvedValue({
      snapshots: [
        { id: 'old', data: { title: 'Old', updatedAtTimestamp: 1 } },
        { id: 'new', data: { title: 'New', updatedAtTimestamp: 5 } },
        { id: 'created', data: { title: 'Created', createdAtTimestamp: 3 } },
      ],
    } as never);

    const posts = await service.loadMyPosts();

    expect(posts.map((post) => post.id)).toEqual(['new', 'created', 'old']);
    expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: 'blogPosts',
        compositeFilter: expect.objectContaining({
          queryConstraints: [
            { type: 'where', fieldPath: 'ownerId', opStr: '==', value: UID },
          ],
        }),
      }),
    );
  });

  it('refuses to work signed out', async () => {
    auth.getUser.mockReturnValue(undefined as never);

    await expect(service.loadMyPosts()).rejects.toThrow('not authenticated');
  });

  it("reads one own post, and nothing of another account's", async () => {
    jest
      .mocked(FirebaseFirestore.getDocument)
      .mockResolvedValueOnce({
        snapshot: { id: 'mine', data: { ownerId: UID, title: 'Mine' } },
      } as never)
      .mockResolvedValueOnce({
        snapshot: { id: 'theirs', data: { ownerId: 'other', title: 'No' } },
      } as never)
      .mockRejectedValueOnce(new Error('permission-denied'));

    await expect(service.loadPost('mine')).resolves.toMatchObject({
      id: 'mine',
    });
    await expect(service.loadPost('theirs')).resolves.toBeUndefined();
    await expect(service.loadPost('refused')).resolves.toBeUndefined();
  });

  it('starts a post with its title only, timestamped', async () => {
    jest.mocked(FirebaseFirestore.addDocument).mockResolvedValue({
      reference: { id: 'post-1', path: 'blogPosts/post-1' },
    } as never);

    await expect(service.createPost('trip-1', 'Hanoi')).resolves.toBe('post-1');
    expect(FirebaseFirestore.addDocument).toHaveBeenCalledWith({
      reference: 'blogPosts',
      data: expect.objectContaining({
        ownerId: UID,
        tripId: 'trip-1',
        title: 'Hanoi',
        blocks: [],
        createdAtTimestamp: expect.any(Number),
        updatedAtTimestamp: expect.any(Number),
      }),
    });
  });

  it('saves the title and blocks and returns the new version', async () => {
    const version = await service.savePost('post-1', {
      title: 'Hanoi',
      blocks: [{ id: 'h', type: 'heading', text: 'Day 1' }],
    });

    expect(FirebaseFirestore.updateDocument).toHaveBeenCalledWith({
      reference: 'blogPosts/post-1',
      data: {
        title: 'Hanoi',
        blocks: [{ id: 'h', type: 'heading', text: 'Day 1' }],
        updatedAt: expect.any(String),
        updatedAtTimestamp: version,
      },
    });
  });

  it('deletes a draft', async () => {
    await service.deletePost('post-1');

    expect(FirebaseFirestore.deleteDocument).toHaveBeenCalledWith({
      reference: 'blogPosts/post-1',
    });
  });

  it('publishes and unpublishes through the callables', async () => {
    jest
      .mocked(FirebaseFunctions.callByName)
      .mockResolvedValueOnce({ data: { slug: 'hanoi' } } as never)
      .mockResolvedValueOnce({ data: { unpublished: true } } as never);

    await expect(service.publishPost('post-1')).resolves.toBe('hanoi');
    await service.unpublishPost('post-1');

    expect(FirebaseFunctions.callByName).toHaveBeenNthCalledWith(1, {
      name: 'publishBlogPost',
      data: { postId: 'post-1' },
    });
    expect(FirebaseFunctions.callByName).toHaveBeenNthCalledWith(2, {
      name: 'unpublishBlogPost',
      data: { postId: 'post-1' },
    });
  });

  it('reads each trip with its Bites', async () => {
    tripApi.loadMyTrips.mockResolvedValue([{ id: 't1' }, { id: 't2' }]);
    tripApi.loadTripBites.mockImplementation(async (trip: { id: string }) =>
      trip.id === 't1' ? [{ id: 'b1' }] : [],
    );

    await expect(service.loadTripsWithBites()).resolves.toEqual([
      { trip: { id: 't1' }, bites: [{ id: 'b1' }] },
      { trip: { id: 't2' }, bites: [] },
    ]);
  });

  it('reads Bites by id, once each, skipping those it cannot read', async () => {
    jest
      .mocked(FirebaseFirestore.getDocument)
      .mockResolvedValueOnce({
        snapshot: { id: 'b1', data: { name: 'Phở' } },
      } as never)
      .mockRejectedValueOnce(new Error('gone'));

    await expect(service.loadBites(['b1', 'b1', 'b2'])).resolves.toEqual([
      { id: 'b1', name: 'Phở' },
    ]);
    expect(FirebaseFirestore.getDocument).toHaveBeenCalledTimes(2);
  });

  it("reads the account's own profile as the author", async () => {
    jest.mocked(FirebaseFirestore.getDocument).mockResolvedValue({
      snapshot: { id: UID, data: { displayName: 'Lena' } },
    } as never);

    await expect(service.loadOwnProfile()).resolves.toEqual({
      displayName: 'Lena',
      userId: UID,
    });
  });

  it("loads the account's own BiteTrails", async () => {
    jest.mocked(FirebaseFirestore.getCollection).mockResolvedValue({
      snapshots: [{ id: 't1', data: { name: 'Hanoi', ownerId: UID } }],
    } as never);

    await expect(service.loadMyBiteTrails()).resolves.toEqual([
      { id: 't1', name: 'Hanoi', ownerId: UID },
    ]);
    expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith(
      expect.objectContaining({ reference: 'biteTrails' }),
    );
  });
});
