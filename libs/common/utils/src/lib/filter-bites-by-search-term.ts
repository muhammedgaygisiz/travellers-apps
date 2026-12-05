import { getSimilarityScore } from './get-similarity-score';
import { normalize } from './normalize';

/** The two fields a Bite search reads. Structural, so `model` is not needed. */
export interface SearchableBite {
  name: string;
  place: string;
}

const matches = (term: string, value: string): boolean => {
  const candidate = normalize(value);

  return (
    candidate.includes(term) || getSimilarityScore(term, candidate).length > 0
  );
};

/**
 * The Bites whose dish or restaurant name matches the term, by substring or
 * fuzzy match, ignoring case, accents and punctuation. An empty term keeps
 * every Bite. Shared by My Bites and somebody else's profile (issue #2424), so
 * both find the same Bites for the same term.
 */
export const filterBitesBySearchTerm = <T extends SearchableBite>(
  bites: readonly T[],
  rawTerm: string,
): T[] => {
  if (!rawTerm) {
    return [...bites];
  }

  const term = normalize(rawTerm);

  return bites.filter(
    (bite) => matches(term, bite.name) || matches(term, bite.place),
  );
};
