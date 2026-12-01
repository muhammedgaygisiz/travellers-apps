import type { PublicUser } from 'model';

/**
 * Whether the signed-in member's profile holds a first Bite nobody has taken
 * the `first_bite_created` event for yet (GitHub issue #2382).
 *
 * Only a recorded first Bite qualifies: the create trigger writes
 * `activation.firstBiteId` once the Bite reached the server, so a Bite still
 * waiting offline is not asked about until it has synced. A backfilled
 * contributor and an activation already reported never qualify, which keeps
 * the callable off every profile snapshot after the first one.
 */
export const hasFirstBiteToReport = (
  profile: Pick<PublicUser, 'activation'> | undefined,
): boolean => {
  const activation = profile?.activation;

  return (
    !!activation?.firstBiteId &&
    !activation.backfilled &&
    !activation.reportedAtTimestamp
  );
};
