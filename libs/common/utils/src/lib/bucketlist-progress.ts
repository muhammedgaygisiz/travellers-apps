/**
 * How much of a bucket list has been tried out, from 0 to 1.
 *
 * The bucket lists page draws its progress bar and its "done" mark from this,
 * and the store celebrates the tick that brings it to 1 (issue #1800), so the
 * two cannot disagree about when a list is complete. An empty list is never
 * complete.
 *
 * Spots count like Bites (issue #2500). Whether a spot was tried is not stored
 * on the list, so the caller passes how many of them were, from `spotBites`.
 */
export const bucketlistProgress = (
  bucketlist:
    | {
        biteIds?: readonly string[];
        triedOutBites?: readonly unknown[];
        spots?: readonly unknown[];
      }
    | null
    | undefined,
  triedSpots = 0,
): number => {
  if (!bucketlist) {
    return 0;
  }

  const spots = bucketlist.spots?.length ?? 0;
  const total = (bucketlist.biteIds?.length ?? 0) + spots;

  if (total === 0) {
    return 0;
  }

  const triedOut =
    (bucketlist.triedOutBites?.length ?? 0) + Math.min(triedSpots, spots);

  return triedOut / total;
};
