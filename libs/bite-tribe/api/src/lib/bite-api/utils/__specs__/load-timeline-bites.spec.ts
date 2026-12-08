import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import type { Bite } from 'model';
import { loadBiteById } from '../load-bite-by-id';
import {
  loadTimeline,
  loadTimelineBites,
  markTimelineBiteViewed,
} from '../load-timeline-bites';

jest.mock('@capacitor-firebase/firestore');
jest.mock('../load-bite-by-id', () => ({ loadBiteById: jest.fn() }));

type Snapshot = { id: string; data: Record<string, unknown> | null };

/** Stands in for the member's timeline and following collections. */
const collections = (timeline: Snapshot[], following: Snapshot[]): void => {
  jest
    .spyOn(FirebaseFirestore, 'getCollection')
    .mockImplementation(async ({ reference }) => ({
      snapshots: (reference.endsWith('/timeline')
        ? timeline
        : following) as never,
    }));
};

/** What each Bite id resolves to; a missing document has an id alone. */
const bites = (byId: Record<string, Partial<Bite>>): void => {
  (loadBiteById as jest.Mock).mockImplementation(async (id: string) => ({
    id,
    likes: [],
    ...byId[id],
  }));
};

const listable = (userId: string): Partial<Bite> => ({
  name: 'Ramen',
  userId,
  imageStatus: 'uploaded',
});

describe('loadTimelineBites', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reads the member own timeline and following', async () => {
    collections([], []);

    await loadTimelineBites('me');

    expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
      reference: 'users/me/timeline',
    });
    expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
      reference: 'users/me/following',
    });
  });

  it('returns nothing and reads no Bite for an empty timeline', async () => {
    collections([], [{ id: 'ana', data: { followedUid: 'ana' } }]);

    await expect(loadTimelineBites('me')).resolves.toEqual([]);
    expect(loadBiteById).not.toHaveBeenCalled();
  });

  it('returns the visible Bites the timeline names', async () => {
    collections(
      [
        { id: 'b1', data: { biteId: 'b1', authorUid: 'ana' } },
        { id: 'b2', data: { biteId: 'b2', authorUid: 'ana' } },
      ],
      [{ id: 'ana', data: { followedUid: 'ana' } }],
    );
    bites({ b1: listable('ana'), b2: listable('ana') });

    const result = await loadTimelineBites('me');

    expect(result.map(({ id }) => id)).toEqual(['b1', 'b2']);
  });

  it('drops a Bite that is gone or no longer listable', async () => {
    collections(
      [
        { id: 'kept', data: { authorUid: 'ana' } },
        { id: 'deleted', data: { authorUid: 'ana' } },
        { id: 'pending', data: { authorUid: 'ana' } },
      ],
      [{ id: 'ana', data: { followedUid: 'ana' } }],
    );
    bites({
      kept: listable('ana'),
      pending: { ...listable('ana'), imageStatus: 'pending' },
    });

    const result = await loadTimelineBites('me');

    expect(result.map(({ id }) => id)).toEqual(['kept']);
  });

  it('drops the Bites of somebody unfollowed before the prune lands', async () => {
    collections(
      [
        { id: 'b1', data: { authorUid: 'ana' } },
        { id: 'b2', data: { authorUid: 'ben' } },
      ],
      [{ id: 'ana', data: { followedUid: 'ana' } }],
    );
    bites({ b1: listable('ana'), b2: listable('ben') });

    const result = await loadTimelineBites('me');

    expect(result.map(({ id }) => id)).toEqual(['b1']);
    expect(loadBiteById).not.toHaveBeenCalledWith('b2');
  });

  it('takes the followed uid from the edge id when the edge names none', async () => {
    collections(
      [
        { id: 'b1', data: { authorUid: 'ana' } },
        { id: 'b2', data: null },
      ],
      [{ id: 'ana', data: null }],
    );
    bites({ b1: listable('ana'), b2: listable('ana') });

    const result = await loadTimelineBites('me');

    expect(result.map(({ id }) => id)).toEqual(['b1']);
  });

  it('fails rather than answering empty when a read is refused', async () => {
    jest
      .spyOn(FirebaseFirestore, 'getCollection')
      .mockRejectedValue(new Error('permission-denied'));

    await expect(loadTimelineBites('me')).rejects.toThrow('permission-denied');
  });
});

describe('loadTimeline (issue #2470)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps when the member opened each Bite, and nothing for an unopened one', async () => {
    collections(
      [
        {
          id: 'seen',
          data: { authorUid: 'ana', viewedAt: '2026-12-08T10:00:00.000Z' },
        },
        { id: 'fresh', data: { authorUid: 'ana' } },
        { id: 'gone', data: { authorUid: 'ana', viewedAt: 'x' } },
      ],
      [{ id: 'ana', data: { followedUid: 'ana' } }],
    );
    bites({ seen: listable('ana'), fresh: listable('ana') });

    const result = await loadTimeline('me');

    expect(
      result.map(({ bite, viewedAt }) => ({ id: bite.id, viewedAt })),
    ).toEqual([
      { id: 'seen', viewedAt: '2026-12-08T10:00:00.000Z' },
      { id: 'fresh', viewedAt: undefined },
    ]);
    expect(result[1]).not.toHaveProperty('viewedAt');
  });
});

describe('markTimelineBiteViewed (issue #2470)', () => {
  it("writes viewedAt alone onto the member's own entry", async () => {
    const updateDocument = jest
      .spyOn(FirebaseFirestore, 'updateDocument')
      .mockResolvedValue();

    await markTimelineBiteViewed('me', 'b1', '2026-12-08T10:00:00.000Z');

    expect(updateDocument).toHaveBeenCalledWith({
      reference: 'users/me/timeline/b1',
      data: { viewedAt: '2026-12-08T10:00:00.000Z' },
    });
  });
});
