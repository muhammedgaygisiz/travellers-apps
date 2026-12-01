import type { FakeFirestore } from './fake-firestore';
import { createFakeFirestore } from './fake-firestore';

let db: FakeFirestore;

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
}));

jest.mock('firebase-functions/https', () => ({
  HttpsError: class HttpsError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

jest.mock('../../shared/callable-options', () => ({
  onAppCheck: jest.fn((handler) => handler),
}));

import {
  claimFirstBiteActivationForUser,
  claimFirstBiteActivationHandler,
  FIRST_BITE_TRACKING_SINCE,
  recordFirstBite,
} from '../first-bite-activation';

const UID = 'member-1';
const HOUR = 60 * 60 * 1000;
const AFTER = FIRST_BITE_TRACKING_SINCE + 24 * HOUR;
const BEFORE = FIRST_BITE_TRACKING_SINCE - 30 * 24 * HOUR;

const seedUser = (data: Record<string, unknown> = {}): void =>
  db.seed(`users/${UID}`, { userId: UID, ...data });

const seedBite = (id: string, createdAtTimestamp: number): void =>
  db.seed(`bites/${id}`, { userId: UID, createdAtTimestamp });

const activation = (): Record<string, unknown> | undefined =>
  db.read(`users/${UID}`)?.['activation'] as
    Record<string, unknown> | undefined;

/** GitHub issue #2382. */
describe('first-Bite activation', () => {
  beforeEach(() => {
    db = createFakeFirestore();
  });

  describe('recordFirstBite', () => {
    it("records a new member's first Bite", async () => {
      seedUser({ createdAtTimestamp: AFTER });
      seedBite('bite-1', AFTER + 2 * HOUR);

      await expect(
        recordFirstBite(UID, 'bite-1', {
          createdAtTimestamp: AFTER + 2 * HOUR,
        }),
      ).resolves.toBe('recorded');

      expect(activation()).toEqual({
        firstBiteId: 'bite-1',
        firstBiteAtTimestamp: AFTER + 2 * HOUR,
      });
    });

    it('leaves the first Bite in place when later Bites are created', async () => {
      seedUser({ createdAtTimestamp: AFTER });

      await recordFirstBite(UID, 'bite-1', { createdAtTimestamp: AFTER });
      await expect(
        recordFirstBite(UID, 'bite-2', { createdAtTimestamp: AFTER + HOUR }),
      ).resolves.toBe('already-recorded');

      expect(activation()?.['firstBiteId']).toBe('bite-1');
    });

    /**
     * Two first Bites from two devices at once. Firestore serialises the two
     * transactions on the user document and retries the loser, which then
     * reads the winner's write. The fake models no contention, so the test
     * plays the retry: the second transaction runs after the first commits.
     */
    it('records one of two concurrent first Bites', async () => {
      seedUser({ createdAtTimestamp: AFTER });

      const phone = await recordFirstBite(UID, 'phone-bite', {
        createdAtTimestamp: AFTER,
      });
      const tabletRetry = await recordFirstBite(UID, 'tablet-bite', {
        createdAtTimestamp: AFTER,
      });

      expect([phone, tabletRetry]).toEqual(['recorded', 'already-recorded']);
      expect(activation()?.['firstBiteId']).toBe('phone-bite');
    });

    it('marks a member who posted before tracking started as backfilled', async () => {
      seedUser({ createdAtTimestamp: BEFORE });
      seedBite('old-bite', BEFORE + HOUR);
      seedBite('new-bite', AFTER);

      await expect(
        recordFirstBite(UID, 'new-bite', { createdAtTimestamp: AFTER }),
      ).resolves.toBe('backfilled');

      expect(activation()).toEqual({ backfilled: true });
    });

    it('activates a member who registered before tracking but never posted', async () => {
      seedUser({ createdAtTimestamp: BEFORE });
      seedBite('first-bite', AFTER);

      await expect(
        recordFirstBite(UID, 'first-bite', { createdAtTimestamp: AFTER }),
      ).resolves.toBe('recorded');
    });

    it('treats a profile without a creation time as possibly older', async () => {
      seedUser();
      seedBite('old-bite', BEFORE);

      await expect(
        recordFirstBite(UID, 'new-bite', { createdAtTimestamp: AFTER }),
      ).resolves.toBe('backfilled');
    });

    it('counts a Bite posted offline before the cut-off as before', async () => {
      seedUser({ createdAtTimestamp: BEFORE });
      seedBite('offline-bite', FIRST_BITE_TRACKING_SINCE - 1);

      await expect(
        recordFirstBite(UID, 'offline-bite', {
          createdAtTimestamp: FIRST_BITE_TRACKING_SINCE - 1,
        }),
      ).resolves.toBe('backfilled');
    });

    it('does not activate an account without a profile', async () => {
      await expect(
        recordFirstBite(UID, 'bite-1', { createdAtTimestamp: AFTER }),
      ).resolves.toBe('no-profile');

      expect(db.exists(`users/${UID}`)).toBe(false);
    });

    it('keeps the rest of the profile', async () => {
      seedUser({ createdAtTimestamp: AFTER, displayName: 'Ana' });

      await recordFirstBite(UID, 'bite-1', { createdAtTimestamp: AFTER });

      expect(db.read(`users/${UID}`)?.['displayName']).toBe('Ana');
    });
  });

  describe('claimFirstBiteActivation', () => {
    it('hands the event to the first caller only', async () => {
      seedUser({
        createdAtTimestamp: AFTER,
        activation: {
          firstBiteId: 'bite-1',
          firstBiteAtTimestamp: AFTER + 5 * HOUR + 59 * 60 * 1000,
        },
      });

      await expect(claimFirstBiteActivationForUser(UID)).resolves.toEqual({
        status: 'claimed',
        hoursToFirstBite: 5,
      });
      await expect(claimFirstBiteActivationForUser(UID)).resolves.toEqual({
        status: 'already-reported',
      });

      expect(activation()?.['firstBiteId']).toBe('bite-1');
      expect(typeof activation()?.['reportedAtTimestamp']).toBe('number');
    });

    it('answers pending while no first Bite is recorded', async () => {
      seedUser({ createdAtTimestamp: AFTER });

      await expect(claimFirstBiteActivationForUser(UID)).resolves.toEqual({
        status: 'pending',
      });
      expect(activation()).toBeUndefined();
    });

    it('never hands the event out for a backfilled contributor', async () => {
      seedUser({ activation: { backfilled: true } });

      await expect(claimFirstBiteActivationForUser(UID)).resolves.toEqual({
        status: 'not-new',
      });
      expect(activation()).toEqual({ backfilled: true });
    });

    it('claims without a duration when the profile has no creation time', async () => {
      seedUser({
        activation: { firstBiteId: 'b', firstBiteAtTimestamp: AFTER },
      });

      await expect(claimFirstBiteActivationForUser(UID)).resolves.toEqual({
        status: 'claimed',
      });
    });

    it('refuses a caller who is not signed in', async () => {
      await expect(
        claimFirstBiteActivationHandler({} as never),
      ).rejects.toMatchObject({ code: 'unauthenticated' });
    });

    it("refuses a table guest's anonymous session", async () => {
      await expect(
        claimFirstBiteActivationHandler({
          auth: {
            uid: 'guest',
            token: { firebase: { sign_in_provider: 'anonymous' } },
          },
        } as never),
      ).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('acts on the caller only', async () => {
      seedUser({
        createdAtTimestamp: AFTER,
        activation: { firstBiteId: 'b', firstBiteAtTimestamp: AFTER },
      });

      await expect(
        claimFirstBiteActivationHandler({ auth: { uid: UID } } as never),
      ).resolves.toMatchObject({ status: 'claimed' });
    });
  });
});
