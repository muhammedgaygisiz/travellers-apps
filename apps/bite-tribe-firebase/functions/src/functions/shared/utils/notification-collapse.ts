/**
 * The identity a notification collapses on.
 *
 * Without one, FCM gives every message its own notification id and the OS keeps
 * all of them: a daily leaderboard message stacks a new entry every morning, and
 * an active account accumulates a wall of them (issue \#1366).
 *
 * The key carries the collapse identity in its first segment and the surface the
 * notification opens in its second:
 *
 * ```text
 * <type>[:<surface>[:<variant>]]
 * ```
 *
 * That layout is what lets the app clear a surface's notifications without
 * knowing the payload that produced them - the delivered notification carries
 * only this key, and the surface can be read straight back out of it. A type
 * whose surface is a fixed page has no id to name, so the key is the type alone
 * and the type doubles as the surface.
 */

/** Separates the segments of a collapse key. */
const SEPARATOR = ':';

/**
 * Builds a key from its segments, or nothing when a segment the key needs is
 * missing.
 *
 * A missing id must not be filled in or dropped: `NEW_BITE_LIKE` alone would
 * collapse likes on unrelated Bites into a single notification. Returning
 * nothing leaves the message uncollapsed, which is the behavior every
 * notification had before this key existed.
 */
const buildKey = (
  type: string,
  ...ids: (string | undefined)[]
): string | undefined =>
  ids.every((id) => !!id) ? [type, ...ids].join(SEPARATOR) : undefined;

/**
 * Reads the collapse identity out of a notification payload.
 *
 * Two notifications sharing a key are the same notification restated, so the
 * later one replaces the earlier rather than joining it in the drawer. Type is
 * always part of the identity: a like and a review on one Bite are different
 * events with different copy, and collapsing them together would lose one.
 *
 * Returns nothing for a payload this app does not collapse, which leaves FCM's
 * default behavior of one notification per message.
 */
export const buildCollapseKey = (
  data: Record<string, string>,
): string | undefined => {
  const type = data['type'];

  if (!type) {
    return undefined;
  }

  switch (type) {
    case 'NEW_BITE':
    case 'NEW_BITE_REVIEW':
    case 'NEW_BITE_LIKE':
    case 'BITE_TAGGED':
      return buildKey(type, data['biteId']);

    case 'NEW_REVIEW_REPLY':
      // A Bite holds many conversations, so replies collapse per thread while
      // still naming the Bite as their surface (issue \#1283).
      return buildKey(type, data['biteId'], data['threadId']);

    case 'NEW_FOLLOWER':
      return buildKey(type, data['followerUid']);

    case 'FOLLOW_REQUEST':
      // One push per requester, so a request withdrawn and sent again
      // replaces the first instead of stacking beside it (issue #2166). Its
      // surface is the follow-requests page, a fixed page, so the type stands
      // in for it and the requester is the variant.
      return buildKey(type, type, data['requesterUid']);

    case 'FOLLOW_REQUEST_ACCEPTED':
      // Opens the owner's profile, so the owner is the surface and opening
      // that profile clears it, as `NEW_FOLLOWER` does (issue #2166).
      return buildKey(type, data['ownerUid']);

    case 'RESTAURANT_NEW_FOLLOWER':
      // The restaurant is the surface, so a later day's push replaces the
      // earlier one and opening the restaurant clears it (issue #2318).
      return buildKey(type, data['restaurantId']);

    case 'DIETARY_LABEL_DISPUTED':
    case 'DIETARY_LABEL_REMOVED':
      // The restaurant is the surface, and each label of each dish is its own
      // notification, so two labels disputed on one dish both stay (#2198).
      return buildKey(
        type,
        data['restaurantId'],
        data['menuItemId'],
        data['label'],
      );

    case 'BITE_DIETARY_LABEL_DISPUTED':
      // The Bite is the surface, and each of its labels is its own
      // notification, so two labels marked on one Bite both stay (#2414).
      return buildKey(type, data['biteId'], data['label']);

    case 'NEW_TABLE_ORDER':
      // The restaurant is the surface - one queue per restaurant - and the
      // table is the variant, so a second round from table 12 replaces the
      // first while table 9 ordering stacks beside it (issue \#1105). The
      // other shape, collapsing the whole restaurant into one notification,
      // would tell a waiter that *a* table has ordered and hide which others
      // did while their phone was in their pocket.
      return buildKey(type, data['restaurantId'], data['tableId']);

    case 'NEW_COUNTRY_BADGE':
      // Two countries earned by the same person are two achievements, so the
      // country is a variant rather than part of the surface. Both still clear
      // when their profile is opened.
      return buildKey(type, data['userId'], data['countryCode']);

    case 'LEADERBOARD_RANK_CHANGE':
      // A Bite's move on the Most liked board (issue #2028) is its own
      // notification, so a creator with two Bites on the board keeps both.
      // The surface segment stays the type, so opening the leaderboard still
      // clears it.
      if (data['board'] === 'mostLiked') {
        return buildKey(type, type, data['biteId']);
      }

      return type;

    case 'WEEKLY_AWARD':
      // A week's result replaces the previous one. Its surface is the
      // leaderboard, so opening it clears the push (issue #2031).
      return buildKey(type, 'LEADERBOARD_RANK_CHANGE');

    case 'YEAR_RECAP_READY':
      // Its surface is the recap, a fixed page, so the type stands in for it
      // and opening the recap clears it (issue #2540).
      return buildKey(type, type, data['year']);

    case 'WEEKLY_BITE_SUMMARY':
    case 'NEW_VERSION_AVAILABLE':
      // A fixed page, sent on a schedule. Yesterday's standing is superseded by
      // today's rather than kept beside it, so the type is the whole key.
      return type;

    default:
      return undefined;
  }
};

/**
 * Reads the surface a collapse key opens.
 *
 * This is what iOS groups on: every notification about one Bite shares a
 * thread, so the OS collapses them under a summary instead of listing each.
 */
export const toSurfaceKey = (collapseKey: string): string => {
  const [type, surface] = collapseKey.split(SEPARATOR);

  return surface ?? type;
};
