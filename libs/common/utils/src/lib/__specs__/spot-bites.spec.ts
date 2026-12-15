import { isSameSpot, spotBites, triedSpotsOf } from '../restaurant-bites';

/** Which of the owner's Bites settle a spot (issue #2500). */
describe('spotBites', () => {
  const maeManee = { latitude: 18.8073, longitude: 98.9835 };
  const spot = { name: 'Khao Soi Mae Manee', position: maeManee };

  it('finds a Bite named like the spot at the place', () => {
    const bite = { place: 'Khao Soi Mae Manee', position: maeManee };

    expect(spotBites([bite], spot)).toEqual([bite]);
  });

  it('finds a Bite linked to the spot restaurant, whatever its name', () => {
    const bite = {
      place: 'Mae Manee',
      restaurantId: 'mae-manee',
      position: { latitude: 18.8074, longitude: 98.9836 },
    };

    expect(spotBites([bite], { ...spot, restaurantId: 'mae-manee' })).toEqual([
      bite,
    ]);
  });

  it('ignores a Bite of that name more than 200 m away, a branch elsewhere', () => {
    const elsewhere = {
      place: 'Khao Soi Mae Manee',
      position: { latitude: 18.79, longitude: 98.99 },
    };

    expect(spotBites([elsewhere], spot)).toEqual([]);
  });

  it('ignores a Bite at the place under another name, and one with no position', () => {
    const neighbour = { place: 'Mango Tango', position: maeManee };
    const unplaced = { place: 'Khao Soi Mae Manee' };

    expect(spotBites([neighbour, unplaced], spot)).toEqual([]);
  });
});

/** How many spots of a list count as tried (issue #2500). */
describe('triedSpotsOf', () => {
  const maeManee = { latitude: 18.8073, longitude: 98.9835 };
  const spots = [
    { name: 'Khao Soi Mae Manee', position: maeManee },
    { name: 'Mango Tango', position: { latitude: 18.79, longitude: 98.99 } },
  ];

  it('counts the spots one of the Bites was eaten at', () => {
    const bite = { place: 'Khao Soi Mae Manee', position: maeManee };

    expect(triedSpotsOf(spots, [bite, bite])).toBe(1);
  });

  it('is 0 without spots or Bites', () => {
    expect(triedSpotsOf(undefined, [])).toBe(0);
    expect(triedSpotsOf(spots, [])).toBe(0);
  });
});

/** One place picked twice, under two place ids (issue #2502). */
describe('isSameSpot', () => {
  const sams = {
    placeId: 'restaurant:sams',
    name: "Sam's",
    restaurantId: 'sams',
    position: { latitude: 47.2069, longitude: 7.5386 },
  };

  it('is one place by place id, or by restaurant', () => {
    expect(isSameSpot(sams, { ...sams, name: 'Other' })).toBe(true);
    expect(
      isSameSpot(sams, { ...sams, placeId: 'ChIJ-sams', name: 'Sams Bar' }),
    ).toBe(true);
  });

  it('is one place by its name within 50 m', () => {
    const google = {
      placeId: 'ChIJ-sams',
      name: "Sam's",
      position: { latitude: 47.2071, longitude: 7.5387 },
    };

    expect(isSameSpot(sams, google)).toBe(true);
  });

  it('is two places by another name, or the same name farther off', () => {
    const neighbour = {
      placeId: 'ChIJ-n',
      name: 'Wengihaus',
      position: sams.position,
    };
    const branch = {
      placeId: 'ChIJ-b',
      name: "Sam's",
      position: { latitude: 47.21, longitude: 7.54 },
    };

    expect(isSameSpot(sams, neighbour)).toBe(false);
    expect(isSameSpot(sams, branch)).toBe(false);
  });
});
