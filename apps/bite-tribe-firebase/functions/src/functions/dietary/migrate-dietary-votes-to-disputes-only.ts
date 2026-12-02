import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { CallableRequest } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { logOperatorAction } from '../shared/operator-log';
import { requireAdmin } from '../shared/roles';
import {
  DIETARY_LABEL_TALLIES_COLLECTION,
  DIETARY_LABEL_VOTES_COLLECTION,
  scopeItemsOf,
  StoredDietaryVote,
  tallyOf,
} from './dietary-votes';

export interface MigrateDietaryVotesToDisputesOnlyResult {
  /** Vote documents looked at: one per account and scope. */
  voteDocuments: number;
  /** Confirmations deleted from them. */
  confirmations: number;
  /** Vote documents deleted because they held nothing but confirmations. */
  emptied: number;
  /** Tally documents rewritten without their confirmation counts. */
  tallies: number;
}

type ScopeItems<T> = Record<string, Record<string, T>>;

/** A scope's votes without its confirmations, and how many there were. */
export const withoutConfirmations = (
  items: ScopeItems<StoredDietaryVote>,
): { items: ScopeItems<StoredDietaryVote>; removed: number } => {
  let removed = 0;
  const kept: ScopeItems<StoredDietaryVote> = {};

  Object.entries(items).forEach(([subjectId, labels]) => {
    Object.entries(labels).forEach(([label, vote]) => {
      if ((vote as { vote?: unknown } | undefined)?.vote === 'dispute') {
        kept[subjectId] = { ...(kept[subjectId] ?? {}), [label]: vote };
      } else {
        removed += 1;
      }
    });
  });

  return { items: kept, removed };
};

/** A scope's counts with only disputes, and a label nobody disputed left out. */
export const disputesOnly = (
  items: ScopeItems<unknown>,
): ScopeItems<{ dispute: number }> => {
  const next: ScopeItems<{ dispute: number }> = {};

  Object.entries(items).forEach(([subjectId, labels]) => {
    Object.entries(labels).forEach(([label, raw]) => {
      const { dispute } = tallyOf(raw);

      if (dispute) {
        next[subjectId] = { ...(next[subjectId] ?? {}), [label]: { dispute } };
      }
    });
  });

  return next;
};

const hasConfirmCount = (items: ScopeItems<unknown>): boolean =>
  Object.values(items).some((labels) =>
    Object.values(labels).some(
      (raw) =>
        typeof raw === 'object' &&
        raw !== null &&
        'confirm' in (raw as Record<string, unknown>),
    ),
  );

/**
 * Deletes every confirmation diners cast before #2414 (`RD-DC-9`) and rewrites
 * the counts without them. Disputes, their counts and every removal are left
 * as they are. A second run finds nothing to change and writes nothing.
 */
export const migrateDietaryVotesToDisputesOnly = async (
  db: Firestore,
): Promise<MigrateDietaryVotesToDisputesOnlyResult> => {
  const result: MigrateDietaryVotesToDisputesOnlyResult = {
    voteDocuments: 0,
    confirmations: 0,
    emptied: 0,
    tallies: 0,
  };
  const votes = await db.collection(DIETARY_LABEL_VOTES_COLLECTION).get();

  for (const voteDoc of votes.docs) {
    result.voteDocuments += 1;

    const { items, removed } = withoutConfirmations(
      scopeItemsOf<StoredDietaryVote>(voteDoc.data()),
    );

    if (!removed) {
      continue;
    }

    result.confirmations += removed;

    if (Object.keys(items).length) {
      await voteDoc.ref.update({ items });
    } else {
      await voteDoc.ref.delete();
      result.emptied += 1;
    }
  }

  const tallies = await db.collection(DIETARY_LABEL_TALLIES_COLLECTION).get();

  for (const tallyDoc of tallies.docs) {
    const items = scopeItemsOf<unknown>(tallyDoc.data());

    if (hasConfirmCount(items)) {
      await tallyDoc.ref.update({ items: disputesOnly(items) });
      result.tallies += 1;
    }
  }

  return result;
};

export const migrateDietaryVotesToDisputesOnlyHandler = async (
  request: CallableRequest<void>,
): Promise<MigrateDietaryVotesToDisputesOnlyResult> => {
  requireAdmin(request);

  logOperatorAction(request, {
    action: 'migrateDietaryVotesToDisputesOnly',
    targetType: 'dietaryVote',
    outcome: 'started',
  });

  const result = await migrateDietaryVotesToDisputesOnly(getFirestore());

  logOperatorAction(request, {
    action: 'migrateDietaryVotesToDisputesOnly',
    targetType: 'dietaryVote',
    outcome: 'succeeded',
    details: { ...result },
  });

  return result;
};

export const migrateDietaryVotesToDisputesOnlyCallable = onAppCheck<void>(
  migrateDietaryVotesToDisputesOnlyHandler,
);
