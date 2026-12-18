import type { DocumentData, Firestore } from 'firebase-admin/firestore';

/**
 * Diners disputing a dietary label (GitHub issues #2197 and #2414), as the
 * backend keeps them. Nobody confirms a label since #2414 (`RD-DC-9`); a
 * `confirm` vote or count stored before it is removed by
 * `migrateDietaryVotesToDisputesOnly` and never read.
 *
 * ```text
 * /dietaryLabelTallies/{scopeKey}         the counts, readable by members
 * /dietaryLabelVotes/{scopeKey}__{uid}    one account's votes, readable by it
 * ```
 *
 * A scope is one Bite (`bite__{biteId}`) or one restaurant's menu
 * (`menu__{restaurantId}`), and inside it `items` is keyed by the Bite or the
 * menu item. Both are written only here, through the Admin SDK; the rules
 * refuse every client write (`UC - Find Dishes That Fit A Dietary Choice`
 * `R-5`).
 *
 * The constants are copies of `libs/bite-tribe-common/model/src/lib/dietary-vote.ts`
 * and `dietary-label.ts`, which this project cannot import;
 * `dietary-votes-parity.spec.ts` keeps them equal.
 */

export const DIETARY_LABEL_TALLIES_COLLECTION = 'dietaryLabelTallies';
export const DIETARY_LABEL_VOTES_COLLECTION = 'dietaryLabelVotes';

export const DIETARY_LABELS = [
  'vegan',
  'vegetarian',
  'pescatarian',
  'alcohol-free',
  'gluten-free',
  'lactose-free',
  'nut-free',
  'halal',
  'kosher',
] as const;

export type DietaryLabel = (typeof DIETARY_LABELS)[number];

/**
 * What a lifestyle label already says about the others (GitHub issue #2557):
 * a vegan dish is vegetarian, a vegetarian one pescatarian. A copy of the
 * model's `DIETARY_LABEL_INCLUDES`, which `dietary-labels-parity.spec.ts`
 * keeps equal to it.
 */
export const DIETARY_LABEL_INCLUDES: Readonly<
  Partial<Record<DietaryLabel, readonly DietaryLabel[]>>
> = {
  vegan: ['vegetarian'],
  vegetarian: ['pescatarian'],
};

/**
 * Whether a label says something a blocked label denies: it is blocked, or
 * it includes one that is, through the chain. A dish whose `vegetarian`
 * diners took away cannot be declared vegan either (#2557).
 */
export const dietaryLabelContradicts = (
  label: DietaryLabel,
  blocked: readonly DietaryLabel[],
): boolean => {
  const seen = new Set<DietaryLabel>();
  const visit = (current: DietaryLabel): boolean => {
    if (seen.has(current)) {
      return false;
    }

    seen.add(current);

    return (
      blocked.includes(current) ||
      (DIETARY_LABEL_INCLUDES[current] ?? []).some(visit)
    );
  };

  return visit(label);
};

export const DIETARY_VOTES = ['dispute'] as const;

export type DietaryVote = (typeof DIETARY_VOTES)[number];

export const DIETARY_DISPUTE_REASONS = [
  'animal-product',
  'alcohol',
  'allergen',
  'got-sick',
  'pork-or-alcohol-served',
  'staff-said-not',
  'other',
  'gluten',
] as const;

export type DietaryDisputeReason = (typeof DIETARY_DISPUTE_REASONS)[number];

/** The reasons a dispute of `label` may give (`RD-DC-9`); see the model. */
export const dietaryDisputeReasonsFor = (
  label: DietaryLabel,
): readonly DietaryDisputeReason[] => {
  switch (label) {
    case 'vegan':
    case 'vegetarian':
    case 'pescatarian':
      return ['animal-product', 'staff-said-not', 'other'];
    case 'alcohol-free':
      return ['alcohol', 'staff-said-not', 'other'];
    case 'gluten-free':
    case 'lactose-free':
    case 'nut-free':
      return ['allergen', 'got-sick', 'staff-said-not', 'other'];
    case 'halal':
    case 'kosher':
      return ['pork-or-alcohol-served', 'staff-said-not', 'other'];
  }
};

export const MAX_DIETARY_VOTE_NOTE_LENGTH = 280;

export const DIETARY_VOTE_MIN_ACCOUNT_AGE_DAYS = 14;

export interface DietaryLabelTally {
  dispute: number;
}

export interface StoredDietaryVote {
  vote: DietaryVote;
  reason?: DietaryDisputeReason;
  note?: string;
  votedAt: string;
}

type ScopeItems<T> = Record<string, Record<string, T>>;

export const isDietaryLabel = (value: unknown): value is DietaryLabel =>
  (DIETARY_LABELS as readonly unknown[]).includes(value);

export const isDietaryVote = (value: unknown): value is DietaryVote =>
  (DIETARY_VOTES as readonly unknown[]).includes(value);

export const isDietaryDisputeReason = (
  value: unknown,
): value is DietaryDisputeReason =>
  (DIETARY_DISPUTE_REASONS as readonly unknown[]).includes(value);

export const biteScopeKey = (biteId: string): string => `bite__${biteId}`;

export const menuScopeKey = (restaurantId: string): string =>
  `menu__${restaurantId}`;

export const ownVotesId = (scopeKey: string, uid: string): string =>
  `${scopeKey}__${uid}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A stored `items` map, with anything that is not a map read as empty. */
export const scopeItemsOf = <T>(
  data: DocumentData | undefined,
): ScopeItems<T> => {
  const items = data?.['items'];

  if (!isRecord(items)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(items).map(([id, labels]) => [
      id,
      (isRecord(labels) ? labels : {}) as Record<string, T>,
    ]),
  );
};

const countOf = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;

/** A stored count; a `confirm` count kept from before #2414 is dropped. */
export const tallyOf = (value: unknown): DietaryLabelTally => ({
  dispute: countOf((value as DietaryLabelTally | undefined)?.dispute),
});

/**
 * The counts after one account's vote on one label moved from `before` to
 * `after`; either may be absent. Never below zero, so a count that drifted
 * cannot go negative.
 */
export const shiftTally = (
  tally: DietaryLabelTally,
  before: DietaryVote | undefined,
  after: DietaryVote | undefined,
): DietaryLabelTally => {
  const next = { ...tally };

  if (before) {
    next[before] = Math.max(0, next[before] - 1);
  }

  if (after) {
    next[after] += 1;
  }

  return next;
};

/**
 * Takes one account's votes out of a scope's counts: what deleting the
 * account does (`R-5`). Returns the counts to write back, with a label or a
 * subject nobody voted on any more left out.
 */
export const withoutVotes = (
  tallies: ScopeItems<unknown>,
  votes: ScopeItems<StoredDietaryVote>,
): ScopeItems<DietaryLabelTally> => {
  const next: ScopeItems<DietaryLabelTally> = {};

  Object.entries(tallies).forEach(([subjectId, labels]) => {
    Object.entries(labels).forEach(([label, raw]) => {
      const removed = votes[subjectId]?.[label]?.vote;
      const tally = shiftTally(
        tallyOf(raw),
        isDietaryVote(removed) ? removed : undefined,
        undefined,
      );

      if (tally.dispute) {
        next[subjectId] = { ...(next[subjectId] ?? {}), [label]: tally };
      }
    });
  });

  return next;
};

/**
 * Removes every vote of `uid` and corrects the counts they were part of, one
 * scope per transaction (`UC - Find Dishes That Fit A Dietary Choice`, issue
 * #2197). Returns the number of votes removed.
 */
export const deleteDietaryLabelVotesByUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const snapshot = await db
    .collection(DIETARY_LABEL_VOTES_COLLECTION)
    .where('uid', '==', uid)
    .get();
  let removed = 0;

  for (const voteDoc of snapshot.docs) {
    removed += await db.runTransaction(async (transaction) => {
      const votesSnapshot = await transaction.get(voteDoc.ref);
      const votes = scopeItemsOf<StoredDietaryVote>(votesSnapshot.data());
      const scopeKey = votesSnapshot.data()?.['scopeKey'];
      const count = Object.values(votes).reduce(
        (sum, labels) => sum + Object.keys(labels).length,
        0,
      );

      if (typeof scopeKey === 'string' && scopeKey) {
        const tallyRef = db
          .collection(DIETARY_LABEL_TALLIES_COLLECTION)
          .doc(scopeKey);
        const tallySnapshot = await transaction.get(tallyRef);

        if (tallySnapshot.exists) {
          transaction.set(tallyRef, {
            ...tallySnapshot.data(),
            items: withoutVotes(scopeItemsOf(tallySnapshot.data()), votes),
          });
        }
      }

      transaction.delete(voteDoc.ref);

      return count;
    });
  }

  return removed;
};

/**
 * Removes a Bite's counts and every vote on it, once the Bite is gone: a vote
 * on nothing is personal data with no purpose left.
 */
export const deleteDietaryLabelVotesForBite = async (
  db: Firestore,
  biteId: string,
): Promise<number> => {
  const scopeKey = biteScopeKey(biteId);
  const votes = await db
    .collection(DIETARY_LABEL_VOTES_COLLECTION)
    .where('scopeKey', '==', scopeKey)
    .get();
  const batch = db.batch();

  votes.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
  batch.delete(db.collection(DIETARY_LABEL_TALLIES_COLLECTION).doc(scopeKey));
  await batch.commit();

  return votes.docs.length;
};
