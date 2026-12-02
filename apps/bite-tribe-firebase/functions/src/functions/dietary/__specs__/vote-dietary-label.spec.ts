import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import { createFakeFirestore } from '../../users/__specs__/fake-firestore';

let db: FakeFirestore;
const creationTimes: Record<string, string> = {};

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
}));

jest.mock('firebase-admin/auth', () => ({
  getAuth: (): unknown => ({
    getUser: async (uid: string): Promise<unknown> => ({
      metadata: { creationTime: creationTimes[uid] },
    }),
  }),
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

jest.mock('../../shared/utils/deployment-stage', () => ({
  resolveDeploymentStage: (): string => 'dev',
}));

jest.mock('../../shared/moderation/content-refusal', () => ({
  recordContentRefusal: jest.fn(),
}));

import { CallableRequest } from 'firebase-functions/https';
import { recordContentRefusal } from '../../shared/moderation/content-refusal';
import {
  deleteDietaryLabelVotesByUser,
  deleteDietaryLabelVotesForBite,
} from '../dietary-votes';
import {
  voteDietaryLabelHandler,
  VoteDietaryLabelRequest,
} from '../vote-dietary-label';

const NOW = new Date('2026-11-26T12:00:00.000Z');
const OLD = '2026-09-01T00:00:00.000Z';
const CREATOR = 'creator';
const OWNER = 'owner';
const DINER = 'diner';
const DINER_2 = 'diner-2';
const BITE = { type: 'bite', biteId: 'b1' };
const DISH = { type: 'menuItem', restaurantId: 'r1', menuItemId: 'm1' };

const as = (
  uid: string,
  data: VoteDietaryLabelRequest,
  provider = 'password',
): CallableRequest<VoteDietaryLabelRequest> =>
  ({
    auth: { uid, token: { firebase: { sign_in_provider: provider } } },
    data,
  }) as unknown as CallableRequest<VoteDietaryLabelRequest>;

const vote = (
  uid: string,
  data: VoteDietaryLabelRequest,
): ReturnType<typeof voteDietaryLabelHandler> =>
  voteDietaryLabelHandler(as(uid, data), NOW);

const eligible = (uid: string): void => {
  creationTimes[uid] = OLD;
  db.seed(`bites/own-${uid}`, { userId: uid, name: 'Own Bite' });
};

/** See GitHub issues #2197 and #2414. */
describe('voteDietaryLabel', () => {
  const VEGAN = { label: 'vegan', vote: 'dispute', reason: 'animal-product' };
  const HALAL = {
    label: 'halal',
    vote: 'dispute',
    reason: 'pork-or-alcohol-served',
  };

  beforeEach(() => {
    db = createFakeFirestore();
    Object.keys(creationTimes).forEach((uid) => delete creationTimes[uid]);
    (recordContentRefusal as jest.Mock).mockClear();
    db.seed('bites/b1', {
      userId: CREATOR,
      restaurantId: 'r1',
      dietaryLabels: ['vegan', 'gluten-free'],
    });
    db.seed('restaurants/r1', { ownerUserIds: [OWNER], menuId: 'menu-1' });
    db.seed('menus/menu-1', {
      categories: [
        {
          items: [
            {
              id: 'm1',
              dietaryLabels: ['halal'],
              variants: [{ id: 'v1', dietaryLabels: ['vegan'] }],
            },
          ],
        },
      ],
    });
    [CREATOR, OWNER, DINER, DINER_2].forEach(eligible);
  });

  it('counts a dispute on a Bite label and keeps it with its reason', async () => {
    await expect(vote(DINER, { target: BITE, ...VEGAN })).resolves.toEqual({
      status: 'saved',
      tally: { dispute: 1 },
    });

    expect(db.read('dietaryLabelTallies/bite__b1')).toMatchObject({
      scopeKey: 'bite__b1',
      biteId: 'b1',
      items: { b1: { vegan: { dispute: 1 } } },
    });
    expect(db.read(`dietaryLabelVotes/bite__b1__${DINER}`)).toEqual({
      uid: DINER,
      scopeKey: 'bite__b1',
      items: {
        b1: {
          vegan: {
            vote: 'dispute',
            reason: 'animal-product',
            votedAt: NOW.toISOString(),
          },
        },
      },
    });
  });

  it('replaces a second dispute on the same label and keeps the count', async () => {
    await vote(DINER, { target: BITE, ...VEGAN });
    await vote(DINER_2, { target: BITE, ...VEGAN });

    await expect(
      vote(DINER, {
        target: BITE,
        ...VEGAN,
        reason: 'staff-said-not',
        note: '  Fish sauce in the dressing. ',
      }),
    ).resolves.toEqual({ status: 'saved', tally: { dispute: 2 } });

    expect(db.read(`dietaryLabelVotes/bite__b1__${DINER}`)?.['items']).toEqual({
      b1: {
        vegan: {
          vote: 'dispute',
          reason: 'staff-said-not',
          note: 'Fish sauce in the dressing.',
          votedAt: NOW.toISOString(),
        },
      },
    });
  });

  it('counts a dispute over a confirmation stored before #2414', async () => {
    db.seed(`dietaryLabelVotes/bite__b1__${DINER}`, {
      uid: DINER,
      scopeKey: 'bite__b1',
      items: { b1: { vegan: { vote: 'confirm', votedAt: OLD } } },
    });
    db.seed('dietaryLabelTallies/bite__b1', {
      scopeKey: 'bite__b1',
      items: { b1: { vegan: { confirm: 4, dispute: 0 } } },
    });

    await expect(vote(DINER, { target: BITE, ...VEGAN })).resolves.toEqual({
      status: 'saved',
      tally: { dispute: 1 },
    });
  });

  it('disputes a dish and a variant row, in one menu scope', async () => {
    await vote(DINER, { target: DISH, ...HALAL });
    await vote(DINER, {
      target: { ...DISH, menuItemId: 'v1' },
      ...VEGAN,
      reason: 'staff-said-not',
    });

    expect(db.read('dietaryLabelTallies/menu__r1')).toMatchObject({
      restaurantId: 'r1',
      items: {
        m1: { halal: { dispute: 1 } },
        v1: { vegan: { dispute: 1 } },
      },
    });
  });

  it.each([
    [CREATOR, BITE, VEGAN, 'own-bite'],
    [OWNER, BITE, VEGAN, 'restaurant-holder'],
    [OWNER, DISH, HALAL, 'restaurant-holder'],
  ])('refuses %s on %j and says why', async (uid, target, labelled, reason) => {
    await expect(vote(uid, { target, ...labelled })).resolves.toEqual({
      status: 'ineligible',
      reason,
    });

    expect(db.exists('dietaryLabelTallies/bite__b1')).toBe(false);
    expect(db.exists('dietaryLabelTallies/menu__r1')).toBe(false);
  });

  it('refuses an account younger than fourteen days', async () => {
    creationTimes[DINER] = '2026-11-20T00:00:00.000Z';

    await expect(vote(DINER, { target: BITE, ...VEGAN })).resolves.toEqual({
      status: 'ineligible',
      reason: 'account-too-new',
    });
  });

  it('refuses an account with no Bite of its own', async () => {
    creationTimes['lurker'] = OLD;

    await expect(vote('lurker', { target: BITE, ...VEGAN })).resolves.toEqual({
      status: 'ineligible',
      reason: 'no-own-bite',
    });
  });

  it('refuses a signed-out caller and a table guest', async () => {
    await expect(
      voteDietaryLabelHandler(
        {
          data: { target: BITE, ...VEGAN },
        } as unknown as CallableRequest<VoteDietaryLabelRequest>,
        NOW,
      ),
    ).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(
      voteDietaryLabelHandler(
        as(DINER, { target: BITE, ...VEGAN }, 'anonymous'),
        NOW,
      ),
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('refuses a label nobody claims on the target', async () => {
    await expect(
      vote(DINER, { target: BITE, ...HALAL, label: 'kosher' }),
    ).rejects.toMatchObject({ code: 'failed-precondition' });
    await expect(vote(DINER, { target: DISH, ...VEGAN })).rejects.toMatchObject(
      { code: 'failed-precondition' },
    );
  });

  it('answers a missing Bite or dish as not found', async () => {
    await expect(
      vote(DINER, { target: { type: 'bite', biteId: 'gone' }, ...VEGAN }),
    ).rejects.toMatchObject({ code: 'not-found' });
    await expect(
      vote(DINER, { target: { ...DISH, menuItemId: 'gone' }, ...HALAL }),
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it.each([
    [{ target: { type: 'review' }, ...VEGAN }],
    [{ target: { type: 'bite', biteId: 'a/b' }, ...VEGAN }],
    [{ target: BITE, ...VEGAN, label: 'keto' }],
    // Nobody confirms a label since #2414 (`RD-DC-9`).
    [{ target: BITE, label: 'vegan', vote: 'confirm' }],
    [{ target: BITE, ...VEGAN, vote: 'maybe' }],
    [{ target: BITE, label: 'vegan', vote: 'dispute' }],
    [{ target: BITE, ...VEGAN, reason: 'meh' }],
    // A reason must fit the label: nobody gets sick from a vegan label, and
    // a gluten dispute is an allergen one now.
    [{ target: BITE, ...VEGAN, reason: 'got-sick' }],
    [{ target: BITE, ...VEGAN, label: 'gluten-free', reason: 'gluten' }],
    [{ target: DISH, ...HALAL, reason: 'got-sick' }],
    [{ target: BITE, ...VEGAN, note: 42 }],
    [{ target: BITE, ...VEGAN, note: 'x'.repeat(281) }],
  ])('rejects malformed input %j', async (data) => {
    await expect(vote(DINER, data)).rejects.toMatchObject({
      code: 'invalid-argument',
    });
  });

  it('takes the reasons that fit an allergen label', async () => {
    await expect(
      vote(DINER, {
        target: BITE,
        label: 'gluten-free',
        vote: 'dispute',
        reason: 'got-sick',
      }),
    ).resolves.toEqual({ status: 'saved', tally: { dispute: 1 } });
  });

  it('refuses an objectionable note and records nothing', async () => {
    await expect(
      vote(DINER, { target: BITE, ...VEGAN, reason: 'other', note: 'cunt' }),
    ).resolves.toEqual({ status: 'refused', field: 'note' });

    expect(db.exists('dietaryLabelTallies/bite__b1')).toBe(false);
    expect(recordContentRefusal).toHaveBeenCalledWith(
      expect.objectContaining({ uid: DINER, surface: 'dietaryVoteNote' }),
    );
  });

  describe('when an account is deleted', () => {
    it('removes its disputes and corrects the counts', async () => {
      await vote(DINER, { target: BITE, ...VEGAN });
      await vote(DINER, {
        target: BITE,
        label: 'gluten-free',
        vote: 'dispute',
        reason: 'allergen',
      });
      await vote(DINER_2, { target: BITE, ...VEGAN });
      await vote(DINER, { target: DISH, ...HALAL });

      await expect(
        deleteDietaryLabelVotesByUser(db as never, DINER),
      ).resolves.toBe(3);

      expect(db.exists(`dietaryLabelVotes/bite__b1__${DINER}`)).toBe(false);
      expect(db.exists(`dietaryLabelVotes/menu__r1__${DINER}`)).toBe(false);
      expect(db.read('dietaryLabelTallies/bite__b1')?.['items']).toEqual({
        b1: { vegan: { dispute: 1 } },
      });
      expect(db.read('dietaryLabelTallies/menu__r1')?.['items']).toEqual({});
    });
  });

  describe('when a Bite is deleted', () => {
    it('removes its counts and every dispute on it', async () => {
      await vote(DINER, { target: BITE, ...VEGAN });
      await vote(DINER, { target: DISH, ...HALAL });

      await expect(
        deleteDietaryLabelVotesForBite(db as never, 'b1'),
      ).resolves.toBe(1);

      expect(db.exists('dietaryLabelTallies/bite__b1')).toBe(false);
      expect(db.exists(`dietaryLabelVotes/bite__b1__${DINER}`)).toBe(false);
      expect(db.exists(`dietaryLabelVotes/menu__r1__${DINER}`)).toBe(true);
    });
  });
});
