import type { Bite, Bucketlist, Spot } from 'model';
import { planItemsOf, triedSpotCount } from '../plan-items';

const spot = (
  placeId: string,
  latitude: number,
  addedAtTimestamp: number,
): Spot =>
  ({
    placeId,
    name: `Place ${placeId}`,
    address: 'Somewhere',
    position: { latitude, longitude: 100.5 },
    addedAt: '',
    addedAtTimestamp,
  }) as Spot;

const bite = (id: string, extra: Partial<Bite> = {}): Bite =>
  ({ id, name: `Bite ${id}`, ...extra }) as Bite;

const near = spot('near', 13.751, 1);
const far = spot('far', 13.9, 2);
const list = {
  id: 'list-1',
  biteIds: ['b-open', 'b-tried'],
  triedOutBites: [{ biteId: 'b-tried' }],
  spots: [near, far],
} as unknown as Bucketlist;
const here = { latitude: 13.75, longitude: 100.5 };

describe('planItemsOf', () => {
  it('is empty without a list', () => {
    expect(planItemsOf(null, [], [], here)).toEqual([]);
    expect(planItemsOf(undefined, [], [], here)).toEqual([]);
  });

  it('runs open items nearest first and tried items below', () => {
    const ownAtNear = bite('own', {
      place: near.name,
      position: near.position,
      createdAtTimestamp: 5,
    });
    const items = planItemsOf(
      list,
      [
        bite('b-open', { position: { latitude: 13.8, longitude: 100.5 } }),
        bite('b-tried', { position: here }),
        bite('not-on-list'),
      ],
      [ownAtNear],
      here,
    );

    expect(items.map(({ key }) => key)).toEqual([
      'bite:b-open',
      'spot:far',
      'bite:b-tried',
      'spot:near',
    ]);
    const tried = items.find(({ key }) => key === 'spot:near');
    expect(tried).toMatchObject({ tried: true, bite: ownAtNear });
    expect(items[0].distance).toBeDefined();
  });

  it('gives a saved Bite its distance, for its card', () => {
    const [item] = planItemsOf(
      list,
      [bite('b-open', { position: { latitude: 13.8, longitude: 100.5 } })],
      [],
      here,
    ).filter(({ kind }) => kind === 'bite');

    expect(item.distance).toBeDefined();
    expect(item.kind === 'bite' && item.bite.distance).toBe(item.distance);
  });

  it('marks a spot tried with the newest of the Bites there', () => {
    const older = bite('older', {
      place: near.name,
      position: near.position,
      createdAtTimestamp: 1,
    });
    const newer = { ...older, id: 'newer', createdAtTimestamp: 9 };
    const items = planItemsOf(list, [], [older, newer], undefined);

    expect(items.find(({ key }) => key === 'spot:near')).toMatchObject({
      bite: newer,
    });
  });

  it('keeps spots newest first without a position', () => {
    const items = planItemsOf({ ...list, biteIds: [] }, [], [], undefined);

    expect(items.map(({ key }) => key)).toEqual(['spot:far', 'spot:near']);
    expect(items[0].distance).toBeUndefined();
  });

  it('reads a list without spots or tried Bites', () => {
    const items = planItemsOf(
      { id: 'bare' } as Bucketlist,
      [bite('b-open')],
      [],
      here,
    );

    expect(items).toEqual([]);
  });

  it('counts the tried spots', () => {
    const items = planItemsOf(
      list,
      [],
      [bite('own', { place: near.name, position: near.position })],
      here,
    );

    expect(triedSpotCount(items)).toBe(1);
  });
});
