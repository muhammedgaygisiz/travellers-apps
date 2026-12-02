import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import { createFakeFirestore } from '../../users/__specs__/fake-firestore';

let db: FakeFirestore;

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
}));

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('firebase-functions/https', () => ({
  HttpsError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

jest.mock('../../shared/callable-options', () => ({
  onAppCheck: jest.fn(
    (options: unknown, handler?: unknown) => handler ?? options,
  ),
}));

import { CallableRequest } from 'firebase-functions/https';
import {
  migrateDietaryVotesToDisputesOnly,
  migrateDietaryVotesToDisputesOnlyHandler,
} from '../migrate-dietary-votes-to-disputes-only';

const AT = '2026-11-20T00:00:00.000Z';

/** See GitHub issue #2414. */
describe('migrateDietaryVotesToDisputesOnly', () => {
  beforeEach(() => {
    db = createFakeFirestore();
    db.seed('dietaryLabelVotes/bite__b1__d1', {
      uid: 'd1',
      scopeKey: 'bite__b1',
      items: {
        b1: {
          vegan: { vote: 'confirm', votedAt: AT },
          halal: {
            vote: 'dispute',
            reason: 'staff-said-not',
            votedAt: AT,
          },
        },
      },
    });
    db.seed('dietaryLabelVotes/menu__r1__d2', {
      uid: 'd2',
      scopeKey: 'menu__r1',
      items: { m1: { vegan: { vote: 'confirm', votedAt: AT } } },
    });
    db.seed('dietaryLabelTallies/bite__b1', {
      scopeKey: 'bite__b1',
      items: {
        b1: {
          vegan: { confirm: 1, dispute: 0 },
          halal: { confirm: 0, dispute: 1 },
        },
      },
    });
    db.seed('dietaryLabelTallies/menu__r1', {
      scopeKey: 'menu__r1',
      items: { m1: { vegan: { confirm: 1, dispute: 0 } } },
    });
    db.seed('dietaryLabelTallies/bite__b2', {
      scopeKey: 'bite__b2',
      items: { b2: { vegan: { dispute: 2 } } },
    });
  });

  it('deletes the confirmations and keeps every dispute', async () => {
    await expect(
      migrateDietaryVotesToDisputesOnly(db as never),
    ).resolves.toEqual({
      voteDocuments: 2,
      confirmations: 2,
      emptied: 1,
      tallies: 2,
    });

    expect(db.read('dietaryLabelVotes/bite__b1__d1')?.['items']).toEqual({
      b1: {
        halal: { vote: 'dispute', reason: 'staff-said-not', votedAt: AT },
      },
    });
    expect(db.exists('dietaryLabelVotes/menu__r1__d2')).toBe(false);
    expect(db.read('dietaryLabelTallies/bite__b1')?.['items']).toEqual({
      b1: { halal: { dispute: 1 } },
    });
    expect(db.read('dietaryLabelTallies/menu__r1')?.['items']).toEqual({});
    expect(db.read('dietaryLabelTallies/bite__b2')?.['items']).toEqual({
      b2: { vegan: { dispute: 2 } },
    });
  });

  it('changes nothing on a second run', async () => {
    await migrateDietaryVotesToDisputesOnly(db as never);

    await expect(
      migrateDietaryVotesToDisputesOnly(db as never),
    ).resolves.toEqual({
      voteDocuments: 1,
      confirmations: 0,
      emptied: 0,
      tallies: 0,
    });
  });

  it('refuses a caller without the admin role', async () => {
    await expect(
      migrateDietaryVotesToDisputesOnlyHandler({
        auth: { uid: 'u', token: {} },
      } as unknown as CallableRequest<void>),
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
