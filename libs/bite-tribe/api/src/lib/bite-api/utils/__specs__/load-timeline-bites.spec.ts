import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import type { Bite } from 'model';
import { loadBiteById } from '../load-bite-by-id';
import { loadTimelineBites } from '../load-timeline-bites';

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
