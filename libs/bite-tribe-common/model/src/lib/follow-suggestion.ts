/**
 * Why a person was suggested to follow (GitHub issue #1708).
 *
 * `nearby` posts within 10 km of the viewer's position, `farther` posts
 * beyond that but within 1,000 km (issue #2473), `curated` is a hand-picked
 * account from `config/newUserFollowUp`, and `active` is among the accounts
 * with the most Bites. The card shows it as a short reason line.
 */
export type FollowSuggestionReason =
  'nearby' | 'farther' | 'curated' | 'active';

/** One person the `suggestPeopleToFollow` callable answers with. */
export interface FollowSuggestion {
  userId: string;
  displayName: string;
  photoUrl?: string;
  biteCount: number;
  reason: FollowSuggestionReason;
  /** For `farther` only: how far their nearest Bite is, in whole km. */
  distanceInKm?: number;
}

/** Where suggestions are shown, which is also the analytics `surface`. */
export type FollowSuggestionSurface =
  'onboarding' | 'following' | 'home' | 'your-tribe';
