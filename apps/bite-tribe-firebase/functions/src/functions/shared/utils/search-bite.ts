import { DocumentData, QueryDocumentSnapshot } from 'firebase-admin/firestore';

export interface SearchBite {
  id: string;
  name: string;
  place: string;
  image?: string;
  imagePath?: string;
  description?: string;
  tags?: string[];
  position?: {
    latitude: number;
    longitude: number;
  };
  /** Feeds the rating shown inside the map marker on the client. */
  rating?: number;
  /**
   * The author, so the client can drop a result it already holds once the
   * viewer blocks them (GitHub issue #1609). Absent on an anonymised Bite.
   */
  userId?: string;
  /**
   * What the dietary filter reads (GitHub issue #2200): the restaurant, the
   * dish the Bite is linked to and its variant, which the client looks up on
   * the restaurant's menu, and the creator's labels. Passed as stored; the
   * client drops a label the vocabulary does not know.
   */
  restaurantId?: string;
  menuItemId?: string;
  variantId?: string;
  dietaryLabels?: string[];
  /** The creator's labels diners disputed, which match no filter (#2414). */
  disputedDietaryLabels?: string[];
}

export const getString = (data: DocumentData, field: string): string =>
  typeof data[field] === 'string' ? data[field] : '';

export const getStringArray = (data: DocumentData, field: string): string[] => {
  const value = data[field];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
};

const getPosition = (data: DocumentData): SearchBite['position'] => {
  const position = data.position;

  if (
    typeof position?.latitude !== 'number' ||
    typeof position?.longitude !== 'number'
  ) {
    return undefined;
  }

  return {
    latitude: position.latitude,
    longitude: position.longitude,
  };
};

/**
 * Ratings are optional on a Bite and a missing one has to stay missing: the
 * marker renders a plain pin for `undefined` but would print a literal "0" for
 * an unrated Bite coerced to a number.
 */
const getRating = (data: DocumentData): number | undefined =>
  typeof data.rating === 'number' && Number.isFinite(data.rating)
    ? data.rating
    : undefined;

export const toSearchBite = (doc: QueryDocumentSnapshot): SearchBite => {
  const bite = doc.data();
  const description = getString(bite, 'description');
  const image = getString(bite, 'image');
  const imagePath = getString(bite, 'imagePath');
  const tags = getStringArray(bite, 'tags');
  const position = getPosition(bite);
  const rating = getRating(bite);
  const userId = getString(bite, 'userId');
  const restaurantId = getString(bite, 'restaurantId');
  const menuItemId = getString(bite, 'menuItemId');
  const variantId = getString(bite, 'variantId');
  const dietaryLabels = getStringArray(bite, 'dietaryLabels');
  const disputedDietaryLabels = getStringArray(bite, 'disputedDietaryLabels');

  return {
    id: getString(bite, 'id') || doc.id,
    name: getString(bite, 'name'),
    place: getString(bite, 'place'),
    ...(image ? { image } : {}),
    ...(imagePath ? { imagePath } : {}),
    ...(description ? { description } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(position ? { position } : {}),
    ...(rating !== undefined ? { rating } : {}),
    ...(userId ? { userId } : {}),
    ...(restaurantId ? { restaurantId } : {}),
    ...(menuItemId ? { menuItemId } : {}),
    ...(variantId ? { variantId } : {}),
    ...(dietaryLabels.length > 0 ? { dietaryLabels } : {}),
    ...(disputedDietaryLabels.length > 0 ? { disputedDietaryLabels } : {}),
  };
};
