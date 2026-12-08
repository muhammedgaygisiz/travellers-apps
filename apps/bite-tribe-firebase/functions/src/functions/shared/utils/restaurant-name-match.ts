import { MatchData, search } from 'fast-fuzzy';

/**
 * Whether a Bite's place names a restaurant, by the rule `matchRestaurantBites`
 * in `libs/common/utils` applies to a fixed restaurant's nearby Bites (GitHub
 * issue #2346). The owner of a mobile vendor is offered the unlinked Bites
 * this rule finds, so it has to be the rule that already decides which Bites
 * count for a restaurant by name.
 *
 * `normalize` and `getSimilarityScore` are copies of the library's own: the
 * Functions project cannot import the workspace libraries.
 * `restaurant-name-match-parity.spec.ts` fails when either differs.
 */

export const normalize = (str: string | undefined = ''): string =>
  str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s!@]/g, '') // remove punctuation except ! and @
    .replace(/\s+/g, ' '); // replace multiple spaces with single space

const FUZZY_THRESHOLD = 0.8;

export const getSimilarityScore = (
  term: string,
  candidate: string,
): MatchData<string>[] =>
  search(term, [candidate], {
    returnMatchData: true,
    threshold: FUZZY_THRESHOLD,
  });

/**
 * Whether `place` names the restaurant called `restaurantName`. An empty place
 * or name names nothing.
 */
export const namesRestaurant = (
  place: string | undefined,
  restaurantName: string | undefined,
): boolean => {
  const normalizedPlace = normalize(place ?? '');
  const normalizedName = normalize(restaurantName ?? '');

  if (!normalizedPlace || !normalizedName) {
    return false;
  }

  return getSimilarityScore(normalizedPlace, normalizedName).length > 0;
};
