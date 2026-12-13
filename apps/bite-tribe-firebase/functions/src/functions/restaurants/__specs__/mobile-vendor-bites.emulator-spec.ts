import { deleteApp, getApps, initializeApp } from 'firebase-admin/app';
import { DocumentData, getFirestore } from 'firebase-admin/firestore';
import { dismissUnlinkedBiteHandler } from '../dismiss-unlinked-bite';
import { linkBiteToRestaurantHandler } from '../link-bite-to-restaurant';
import {
  listUnlinkedBitesForRestaurantHandler,
  UNLINKED_BITES_PAGE_SIZE,
} from '../list-unlinked-bites-for-restaurant';

/**
 * Linking a mobile vendor's earlier Bites (GitHub issue #2346), against the
 * Firestore emulator.
 *
 * The unit specs fake Firestore. What only the emulator answers is whether
 * the real queries behave as the handlers assume: the `restaurantId == ''`
 * read ordered by `createdAtTimestamp` and paged with `startAfter` on a
 * projected snapshot, the `array-contains` read of the candidates inside a
 * transaction, and the dismissal read back from its subcollection.
 */
const PROJECT_ID = 'bite-tribe-emulator-tests';

const VENDOR = 'vendor-pasta-bike';
const OWNER = 'owner-vendor';

const request = <T>(data: T, uid = OWNER): never =>
  ({ auth: { uid, token: { roles: ['business'] } }, data }) as never;

const clear = async (): Promise<void> => {
  const db = getFirestore();

  await Promise.all([
    db.recursiveDelete(db.collection('restaurants')),
    db.recursiveDelete(db.collection('bites')),
    db.recursiveDelete(db.collection('restaurantCandidates')),
  ]);
};

let timestamp = 1_000;

const addBite = async (id: string, fields: DocumentData): Promise<void> => {
  timestamp += 1;
  await getFirestore()
    .collection('bites')
    .doc(id)
    .set({
      name: 'Cacio e pepe',
      restaurantId: '',
      imageStatus: 'uploaded',
      userId: 'guest-1',
      position: { latitude: 40.85, longitude: 14.27 },
      createdAtTimestamp: timestamp,
      ...fields,
    });
};

const listed = async (): Promise<string[]> =>
  (
    await listUnlinkedBitesForRestaurantHandler(
      request({ restaurantId: VENDOR }),
    )
  ).bites.map(({ id }) => id);

describe('mobile vendor Bites', () => {
  beforeAll(() => {
    if (!process.env['FIRESTORE_EMULATOR_HOST']) {
      throw new Error(
        'mobile vendor Bites specs require the Firestore emulator.',
      );
    }

    if (!getApps().length) {
      initializeApp({ projectId: PROJECT_ID });
    }
  });

  beforeEach(async () => {
    await clear();
    timestamp = 1_000;
    await getFirestore()
      .collection('restaurants')
      .doc(VENDOR)
      .set({
        name: 'Pasta Bike',
        mobile: true,
        ownerUserIds: [OWNER],
      });
  });

  afterAll(async () => {
    await clear();
    await Promise.all(getApps().map((app) => deleteApp(app)));
  });

  it('finds the Bites naming the vendor across pages, newest first', async () => {
    await addBite('oldest-match', { place: 'Pasta Bike' });

    for (let index = 0; index < UNLINKED_BITES_PAGE_SIZE + 20; index += 1) {
      await addBite(`noise-${index}`, { place: 'Pizzeria Da Michele' });
    }

    await addBite('newest-match', { place: 'pasta bike!' });
    await addBite('linked', { place: 'Pasta Bike', restaurantId: 'other' });

    expect(await listed()).toEqual(['newest-match', 'oldest-match']);
  });

  it('links a Bite, takes it out of its candidate, and lists it no more', async () => {
    await addBite('bite-1', { place: 'Pasta Bike', rating: 5 });
    await addBite('bite-2', { place: 'Pasta Bike', rating: 3 });
    await getFirestore()
      .collection('restaurantCandidates')
      .doc('pasta-bike-sr2yk')
      .set({
        name: 'Pasta Bike',
        status: 'pending',
        position: { latitude: 40.85, longitude: 14.27 },
        biteIds: ['bite-1', 'bite-2'],
        evidence: {
          biteCount: 2,
          placeNames: { 'Pasta Bike': 2 },
          averageRating: 4,
        },
      });

    await linkBiteToRestaurantHandler(
      request({ biteId: 'bite-1', restaurantId: VENDOR }),
    );

    const db = getFirestore();
    const bite = (await db.collection('bites').doc('bite-1').get()).data();
    const candidate = (
      await db.collection('restaurantCandidates').doc('pasta-bike-sr2yk').get()
    ).data();

    expect(bite?.['restaurantId']).toBe(VENDOR);
    expect(candidate).toMatchObject({
      biteIds: ['bite-2'],
      evidence: {
        biteCount: 1,
        placeNames: { 'Pasta Bike': 1 },
        averageRating: 3,
      },
    });
    expect(await listed()).toEqual(['bite-2']);
  });

  it('deletes the candidate the last Bite leaves', async () => {
    await addBite('bite-1', { place: 'Pasta Bike' });
    await getFirestore()
      .collection('restaurantCandidates')
      .doc('pasta-bike-sr2yk')
      .set({
        name: 'Pasta Bike',
        status: 'pending',
        biteIds: ['bite-1'],
        evidence: { biteCount: 1, placeNames: { 'Pasta Bike': 1 } },
      });

    await linkBiteToRestaurantHandler(
      request({ biteId: 'bite-1', restaurantId: VENDOR }),
    );

    expect(
      (
        await getFirestore()
          .collection('restaurantCandidates')
          .doc('pasta-bike-sr2yk')
          .get()
      ).exists,
    ).toBe(false);
  });

  it('keeps a dismissed Bite out of the list', async () => {
    await addBite('bite-1', { place: 'Pasta Bike' });
    await addBite('bite-2', { place: 'Pasta Bike' });

    await dismissUnlinkedBiteHandler(
      request({ biteId: 'bite-1', restaurantId: VENDOR }),
    );

    expect(await listed()).toEqual(['bite-2']);
    expect(
      (await getFirestore().collection('bites').doc('bite-1').get()).data()?.[
        'restaurantId'
      ],
    ).toBe('');
  });
});
