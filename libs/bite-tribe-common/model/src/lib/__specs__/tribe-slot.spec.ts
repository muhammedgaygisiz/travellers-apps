import type { Bite } from '../bite';
import type { TimelineBite } from '../timeline';
import {
  biteCreatedAtMs,
  decideTribeSlot,
  TRIBE_RAIL_MAX_BITES,
  tribeSlotAuthorIds,
} from '../tribe-slot';

const HERE = { latitude: 47.37, longitude: 8.54 };
const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.parse('2026-12-08T12:00:00Z');

/** A timeline Bite `km` north of {@link HERE}, posted `hoursAgo` before NOW. */
const entry = (
  id: string,
  km: number,
  hoursAgo: number,
  userId = `author-${id}`,
  extra: Partial<Bite> & { viewedAt?: string } = {},
): TimelineBite => {
  const { viewedAt, ...biteExtra } = extra;

  return {
    bite: {
      id,
      name: id,
      userId,
      createdAt: new Date(NOW - hoursAgo * HOUR_MS).toISOString(),
      position: {
        latitude: HERE.latitude + km / 111.2,
        longitude: HERE.longitude,
      },
      ...biteExtra,
    } as Bite,
    ...(viewedAt ? { viewedAt } : {}),
  };
};

describe('decideTribeSlot', () => {
  it('is empty without a timeline Bite', () => {
    expect(decideTribeSlot({ bites: [], position: HERE, now: NOW })).toEqual({
      state: 'empty',
    });
  });

  it('rails the unopened Bites of the last 24 hours from anywhere, newest first', () => {
    const slot = decideTribeSlot({
      bites: [
        entry('near-5h', 1, 5),
        entry('far-1h', 900, 1),
        entry('near-30h', 1, 30),
      ],
      position: HERE,
      now: NOW,
    });

    expect(slot.state).toBe('rail');
    if (slot.state !== 'rail') return;
    expect(slot.bites.map(({ bite }) => bite.id)).toEqual([
      'far-1h',
      'near-5h',
    ]);
    expect(slot.newCount).toBe(2);
  });

  it('gives a nearby Bite its distance and a far one none', () => {
    const slot = decideTribeSlot({
      bites: [entry('near', 1, 3), entry('far', 900, 4)],
      position: HERE,
      now: NOW,
    });

    if (slot.state !== 'rail') throw new Error(slot.state);
    expect(slot.bites[0].distanceInM).toBeCloseTo(1000, -2);
    expect(slot.bites[1]).not.toHaveProperty('distanceInM');
  });

  it('marks a Bite new for its first 2 hours only', () => {
    const slot = decideTribeSlot({
      bites: [entry('fresh', 1, 1.9), entry('older', 1, 2.1)],
      position: HERE,
      now: NOW,
    });

    if (slot.state !== 'rail') throw new Error(slot.state);
    expect(slot.bites.map(({ isNew }) => isNew)).toEqual([true, false]);
  });

  it('gives each rail Bite the share of its 24 hours left', () => {
    const slot = decideTribeSlot({
      bites: [entry('a', 1, 0), entry('b', 1, 6), entry('c', 1, 23)],
      position: HERE,
      now: NOW,
    });

    if (slot.state !== 'rail') throw new Error(slot.state);
    expect(slot.bites.map(({ timeLeft }) => timeLeft)).toEqual([
      1,
      0.75,
      expect.closeTo(1 / 24, 5),
    ]);
    expect(slot.bites[1].ageMs).toBe(6 * HOUR_MS);
  });

  it('leaves out a Bite exactly 24 hours old', () => {
    const slot = decideTribeSlot({
      bites: [entry('expired', 1, 24)],
      position: HERE,
      now: NOW,
    });

    expect(slot.state).toBe('nearby');
  });

  it('leaves out a Bite opened before the read and one opened since', () => {
    const slot = decideTribeSlot({
      bites: [
        entry('read-before', 1, 1, 'ana', {
          viewedAt: '2026-12-08T11:30:00Z',
        }),
        entry('read-since', 1, 2),
        entry('unopened', 1, 3),
      ],
      position: HERE,
      now: NOW,
      viewedIds: new Set(['read-since']),
    });

    if (slot.state !== 'rail') throw new Error(slot.state);
    expect(slot.bites.map(({ bite }) => bite.id)).toEqual(['unopened']);
    expect(slot.newCount).toBe(1);
  });

  it('holds ten Bites at most while counting every one', () => {
    const slot = decideTribeSlot({
      bites: Array.from({ length: 12 }, (_, index) =>
        entry(`b${index}`, 1, index + 0.5),
      ),
      position: HERE,
      now: NOW,
    });

    if (slot.state !== 'rail') throw new Error(slot.state);
    expect(slot.bites).toHaveLength(TRIBE_RAIL_MAX_BITES);
    expect(slot.newCount).toBe(12);
  });

  it('shows one nearby line with up to three distinct authors once all are opened', () => {
    const slot = decideTribeSlot({
      bites: [
        entry('a', 1, 1, 'ana', { viewedAt: '2026-12-08T11:30:00Z' }),
        entry('b', 2, 30, 'ana'),
        entry('c', 3, 40, 'ben'),
        entry('d', 4, 50, 'cem'),
        entry('e', 5, 60, 'dev'),
      ],
      position: HERE,
      now: NOW,
    });

    expect(slot).toEqual({
      state: 'nearby',
      count: 5,
      authors: [{ userId: 'ana' }, { userId: 'ben' }, { userId: 'cem' }],
    });
  });

  it('names the most recent Bite when the tribe is only far away', () => {
    const slot = decideTribeSlot({
      bites: [entry('older', 900, 50, 'tom'), entry('newer', 800, 30, 'tom')],
      position: HERE,
      now: NOW,
      authors: new Map([['tom', { userId: 'tom', displayName: 'Tom' }]]),
    });

    expect(slot).toEqual({
      state: 'far',
      bite: expect.objectContaining({ id: 'newer' }),
      author: { userId: 'tom', displayName: 'Tom' },
    });
  });

  it('still rails recent Bites without a position, with no distances', () => {
    const slot = decideTribeSlot({
      bites: [entry('a', 1, 1)],
      position: null,
      now: NOW,
    });

    if (slot.state !== 'rail') throw new Error(slot.state);
    expect(slot.bites[0]).not.toHaveProperty('distanceInM');
  });

  it('names the far line without a position once nothing is recent', () => {
    expect(
      decideTribeSlot({
        bites: [entry('a', 1, 30)],
        position: null,
        now: NOW,
      }).state,
    ).toBe('far');
  });

  it('leaves a Bite without a creation time out of the rail', () => {
    const slot = decideTribeSlot({
      bites: [
        {
          bite: {
            id: 'undated',
            userId: 'ana',
            position: HERE,
          } as Bite,
        },
      ],
      position: HERE,
      now: NOW,
    });

    expect(slot.state).toBe('nearby');
  });

  it('lists the uids each state names', () => {
    const rail = decideTribeSlot({
      bites: [entry('a', 1, 1, 'ana'), entry('b', 900, 2, 'ana')],
      position: HERE,
      now: NOW,
    });

    expect(tribeSlotAuthorIds(rail)).toEqual(['ana']);
    expect(tribeSlotAuthorIds({ state: 'empty' })).toEqual([]);
    expect(
      tribeSlotAuthorIds(
        decideTribeSlot({
          bites: [entry('a', 900, 30, 'tom')],
          position: HERE,
          now: NOW,
        }),
      ),
    ).toEqual(['tom']);
    expect(
      tribeSlotAuthorIds(
        decideTribeSlot({
          bites: [entry('a', 1, 30, 'ben')],
          position: HERE,
          now: NOW,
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
