import type { Bite } from '../bite';
import {
  biteCreatedAtMs,
  decideTribeSlot,
  TRIBE_RAIL_MAX_BITES,
  tribeSlotAuthorIds,
} from '../tribe-slot';

const HERE = { latitude: 47.37, longitude: 8.54 };

/** A Bite `km` north of {@link HERE}, created at `createdAt`. */
const bite = (
  id: string,
  km: number,
  createdAt: string,
  userId = `author-${id}`,
  extra: Partial<Bite> = {},
): Bite =>
  ({
    id,
    name: id,
    userId,
    createdAt,
    position: {
      latitude: HERE.latitude + km / 111.2,
      longitude: HERE.longitude,
    },
    ...extra,
  }) as Bite;

describe('decideTribeSlot', () => {
  it('is empty without a timeline Bite', () => {
    expect(decideTribeSlot({ bites: [], position: HERE })).toEqual({
      state: 'empty',
    });
  });

  it('shows the rail when a nearby Bite is newer than the seen marker, nearest first', () => {
    const slot = decideTribeSlot({
      bites: [
        bite('old-near', 1, '2026-11-01T00:00:00Z'),
        bite('new-nearer', 0.5, '2026-11-20T00:00:00Z'),
        bite('new-far', 50, '2026-11-25T00:00:00Z'),
      ],
      position: HERE,
      seenAt: '2026-11-10T00:00:00Z',
    });

    expect(slot.state).toBe('rail');
    if (slot.state !== 'rail') return;
    expect(slot.newCount).toBe(1);
    expect(slot.bites.map(({ bite }) => bite.id)).toEqual([
      'new-nearer',
      'old-near',
    ]);
    expect(slot.bites.map(({ isNew }) => isNew)).toEqual([true, false]);
    expect(slot.bites[0].distanceInM).toBeGreaterThan(400);
    expect(slot.bites[0].distanceInM).toBeLessThan(600);
  });

  it('counts every nearby Bite as new before the member has seen the rail', () => {
    const slot = decideTribeSlot({
      bites: [bite('a', 1, '2026-11-01T00:00:00Z')],
      position: HERE,
    });

    expect(slot).toMatchObject({ state: 'rail', newCount: 1 });
  });

  it('holds ten Bites at most while counting every new one', () => {
    const bites = Array.from({ length: 12 }, (_, index) =>
      bite(`b${index}`, index * 0.5, '2026-11-20T00:00:00Z'),
    );
    const slot = decideTribeSlot({ bites, position: HERE });

    expect(slot).toMatchObject({ state: 'rail', newCount: 12 });
    if (slot.state !== 'rail') return;
    expect(slot.bites).toHaveLength(TRIBE_RAIL_MAX_BITES);
  });

  it('shows one nearby line with up to three distinct authors when nothing is new', () => {
    const slot = decideTribeSlot({
      bites: [
        bite('a', 1, '2026-11-01T00:00:00Z', 'ana'),
        bite('b', 2, '2026-11-01T00:00:00Z', 'ana'),
        bite('c', 3, '2026-11-01T00:00:00Z', 'ben'),
        bite('d', 4, '2026-11-01T00:00:00Z', 'chloe'),
        bite('e', 5, '2026-11-01T00:00:00Z', 'dev'),
      ],
      position: HERE,
      seenAt: '2026-11-10T00:00:00Z',
      authors: new Map([['ana', { userId: 'ana', displayName: 'Ana' }]]),
    });

    expect(slot).toEqual({
      state: 'nearby',
      count: 5,
      authors: [
        { userId: 'ana', displayName: 'Ana' },
        { userId: 'ben' },
        { userId: 'chloe' },
      ],
    });
  });

  it('names the most recent Bite when the tribe is only far away', () => {
    const slot = decideTribeSlot({
      bites: [
        bite('older', 50, '2026-11-01T00:00:00Z', 'ana'),
        bite('latest', 900, '2026-11-25T00:00:00Z', 'tom'),
      ],
      position: HERE,
      authors: new Map([['tom', { userId: 'tom', displayName: 'Tom' }]]),
    });

    expect(slot).toMatchObject({
      state: 'far',
      bite: { id: 'latest' },
      author: { displayName: 'Tom' },
    });
  });

  it('skips both nearby states without a position', () => {
    const slot = decideTribeSlot({
      bites: [bite('near', 0.1, '2026-11-25T00:00:00Z')],
      position: undefined,
    });

    expect(slot).toMatchObject({ state: 'far', bite: { id: 'near' } });
  });

  it('leaves a Bite without a position or a creation time out of the nearby and new counts', () => {
    const slot = decideTribeSlot({
      bites: [
        bite('no-time', 1, '', 'ana', { createdAt: undefined }),
        {
          ...bite('no-place', 1, '2026-11-25T00:00:00Z'),
          position: undefined,
        } as unknown as Bite,
      ],
      position: HERE,
      seenAt: '2026-11-10T00:00:00Z',
    });

    expect(slot).toMatchObject({ state: 'nearby', count: 1 });
  });

  it('lists the uids each state names', () => {
    const rail = decideTribeSlot({
      bites: [
        bite('a', 1, '2026-11-20T00:00:00Z', 'ana'),
        bite('b', 2, '2026-11-20T00:00:00Z', 'ana'),
      ],
      position: HERE,
    });

    expect(tribeSlotAuthorIds(rail)).toEqual(['ana']);
    expect(tribeSlotAuthorIds({ state: 'empty' })).toEqual([]);
    expect(
      tribeSlotAuthorIds(
        decideTribeSlot({
          bites: [bite('a', 900, '2026-11-20T00:00:00Z', 'tom')],
          position: HERE,
        }),
      ),
    ).toEqual(['tom']);
    expect(
      tribeSlotAuthorIds(
        decideTribeSlot({
          bites: [bite('a', 1, '2026-11-01T00:00:00Z', 'ben')],
          position: HERE,
          seenAt: '2026-11-10T00:00:00Z',
        }),
      ),
    ).toEqual(['ben']);
  });
});

describe('biteCreatedAtMs', () => {
  it('prefers the timestamp, then the ISO date, then nothing', () => {
    expect(
      biteCreatedAtMs({
        createdAtTimestamp: 5,
        createdAt: '2026-01-01',
      } as Bite),
    ).toBe(5);
    expect(biteCreatedAtMs({ createdAt: '1970-01-01T00:00:01Z' } as Bite)).toBe(
      1000,
    );
    expect(biteCreatedAtMs({ createdAt: 'nonsense' } as Bite)).toBeUndefined();
    expect(biteCreatedAtMs({} as Bite)).toBeUndefined();
  });
});
