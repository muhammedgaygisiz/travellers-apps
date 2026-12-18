import {
  dietaryLabelContradicts,
  dietaryLabelsOf,
  isDietaryLabel,
  type DietaryLabel,
} from './dietary-label';

/**
 * Diners disputing a dietary label (GitHub issues #2197 and #2414, epic
 * #2193).
 *
 * A label is disputed where it is claimed: a creator's label on their Bite, or
 * a restaurant's label on one of its menu items. Nobody confirms a label
 * (`RD-DC-9`): a diner cannot tell by eating a dish whether it is halal or free
 * of an allergen, so only the restaurant's own declaration confirms anything.
 * The disputes and the counts are kept server-side by `voteDietaryLabel`, and
 * no client writes either (`UC - Find Dishes That Fit A Dietary Choice` `R-5`).
 *
 * The constants here are repeated in
 * `apps/bite-tribe-firebase/functions/src/functions/dietary/dietary-votes.ts`,
 * because the Functions project cannot reach a library;
 * `dietary-votes-parity.spec.ts` keeps the two equal.
 */

/** The only vote there is since #2414; the field is kept for stored votes. */
export const DIETARY_VOTES = ['dispute'] as const;

export type DietaryVote = (typeof DIETARY_VOTES)[number];

/**
 * Why a diner disputes a label, from a fixed list. `gluten` is no longer
 * offered (#2414) and stays so the disputes cast with it still read.
 */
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

/**
 * The reasons a diner may give for disputing a label: only what they can have
 * observed for that label (`RD-DC-9`). `got-sick` is offered for the three
 * allergen labels alone, where it is evidence; on halal or kosher it is not.
 */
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

/** The longest optional note a diner may add to a dispute. */
export const MAX_DIETARY_VOTE_NOTE_LENGTH = 280;

/** How long an account must exist before it may vote, in days. */
export const DIETARY_VOTE_MIN_ACCOUNT_AGE_DAYS = 14;

/** What is voted on: a creator's labels on a Bite, or a menu item's. */
export type DietaryVoteTarget =
  | { type: 'bite'; biteId: string }
  | { type: 'menuItem'; restaurantId: string; menuItemId: string };

export interface DietaryLabelTally {
  dispute: number;
}

/** The counts for one Bite or one menu item, by label. */
export type DietaryLabelTallies = Partial<
  Record<DietaryLabel, DietaryLabelTally>
>;

/** The caller's own votes on one Bite or one menu item, by label. */
export type DietaryOwnVotes = Partial<Record<DietaryLabel, DietaryVote>>;

/** Why `voteDietaryLabel` refused the caller, shown to them as it is. */
export const DIETARY_VOTE_INELIGIBLE_REASONS = [
  'own-bite',
  'restaurant-holder',
  'account-too-new',
  'no-own-bite',
] as const;

export type DietaryVoteIneligibleReason =
  (typeof DIETARY_VOTE_INELIGIBLE_REASONS)[number];

export type VoteDietaryLabelResult =
  | { status: 'saved'; tally: DietaryLabelTally }
  | { status: 'ineligible'; reason: DietaryVoteIneligibleReason }
  | { status: 'refused'; field: 'note' };

export interface VoteDietaryLabelRequest {
  target: DietaryVoteTarget;
  label: DietaryLabel;
  vote: DietaryVote;
  reason?: DietaryDisputeReason;
  note?: string;
}

/**
 * The document holding a target's counts, and the caller's votes beside it.
 * A Bite has one of each; a restaurant's whole menu shares one, keyed inside
 * by menu item, so a menu costs two reads rather than two per dish.
 */
export const dietaryVoteScopeKey = (target: DietaryVoteTarget): string =>
  target.type === 'bite'
    ? `bite__${target.biteId}`
    : `menu__${target.restaurantId}`;

/** The key of one target inside its scope document. */
export const dietaryVoteSubjectId = (target: DietaryVoteTarget): string =>
  target.type === 'bite' ? target.biteId : target.menuItemId;

/** The caller's vote document in a scope. */
export const dietaryOwnVotesId = (scopeKey: string, uid: string): string =>
  `${scopeKey}__${uid}`;

const countOf = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;

/**
 * Stored counts as readers see them: known labels only, whole non-negative
 * numbers, and a label nobody voted on left out.
 */
export const dietaryLabelTalliesOf = (value: unknown): DietaryLabelTallies => {
  if (typeof value !== 'object' || value === null) {
    return {};
  }

  const tallies: DietaryLabelTallies = {};

  Object.entries(value as Record<string, unknown>).forEach(([label, raw]) => {
    if (!isDietaryLabel(label) || typeof raw !== 'object' || raw === null) {
      return;
    }

    // A `confirm` count stored before #2414 is not read.
    const dispute = countOf((raw as Record<string, unknown>)['dispute']);

    if (dispute) {
      tallies[label] = { dispute };
    }
  });

  return tallies;
};

/** The counts of every subject in a scope document, by subject id. */
export const dietaryScopeTalliesOf = (
  data: unknown,
): Record<string, DietaryLabelTallies> => {
  const items = (data as { items?: unknown } | undefined)?.items;

  if (typeof items !== 'object' || items === null) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(items as Record<string, unknown>).map(([id, tallies]) => [
      id,
      dietaryLabelTalliesOf(tallies),
    ]),
  );
};

/** The caller's votes on every subject in a scope, by subject id. */
export const dietaryScopeOwnVotesOf = (
  data: unknown,
): Record<string, DietaryOwnVotes> => {
  const items = (data as { items?: unknown } | undefined)?.items;

  if (typeof items !== 'object' || items === null) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(items as Record<string, unknown>).map(([id, labels]) => {
      const votes: DietaryOwnVotes = {};

      if (typeof labels === 'object' && labels !== null) {
        Object.entries(labels as Record<string, unknown>).forEach(
          ([label, entry]) => {
            const vote = (entry as { vote?: unknown } | null)?.vote;

            if (
              isDietaryLabel(label) &&
              (DIETARY_VOTES as readonly unknown[]).includes(vote)
            ) {
              votes[label] = vote as DietaryVote;
            }
          },
        );
      }

      return [id, votes];
    }),
  );
};

/**
 * A creator's labels on a Bite, split by whether diners' disputes have marked
 * them (`R-15`, #2414). A marked label stays the creator's, and on the Bite,
 * until the creator removes it; it matches no dietary filter meanwhile. The
 * mark is the backend's `disputedDietaryLabels`, read only for labels the Bite
 * still carries, so a label the creator took off is no longer marked.
 */
export const creatorDietaryLabelsOf = (
  bite:
    | {
        dietaryLabels?: unknown;
        disputedDietaryLabels?: unknown;
      }
    | undefined,
): { labels: DietaryLabel[]; disputed: DietaryLabel[] } => {
  const labels = dietaryLabelsOf(bite?.dietaryLabels);
  const marked = dietaryLabelsOf(bite?.disputedDietaryLabels);

  return {
    labels,
    disputed: labels.filter((label) => marked.includes(label)),
  };
};

/**
 * The creator's labels a dietary filter may match: those not disputed, and
 * none that includes a disputed one - a Bite whose `vegetarian` diners
 * disputed is not vegan through its creator's `vegan` either (#2557).
 */
export const undisputedCreatorDietaryLabelsOf = (
  bite:
    { dietaryLabels?: unknown; disputedDietaryLabels?: unknown } | undefined,
): DietaryLabel[] => {
  const { labels, disputed } = creatorDietaryLabelsOf(bite);

  return labels.filter((label) => !dietaryLabelContradicts(label, disputed));
};
