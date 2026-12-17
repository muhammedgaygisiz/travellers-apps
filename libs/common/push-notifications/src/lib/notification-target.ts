import { PATH } from 'utils';

/**
 * Where a tapped notification takes the user.
 *
 * The tap is turned into a target rather than into a navigation so the decision
 * (what the notification is about) stays separate from the timing (when the app
 * is ready to show it). Startup can only postpone a target it can hold on to
 * (issue #1244).
 */
export type NotificationTarget = {
  /** Router commands, as passed to `navigateForward`. */
  commands: string[];
  /** Navigation extras, omitted when the target needs none. */
  extras?: { queryParams: Record<string, string> };
};

/**
 * Turns the week bounds of a weekly summary payload into navigation query
 * params. Push data arrives as strings, and a payload without a complete range
 * yields no params at all so the page can pick its own default week.
 */
const toWeekRangeOptions = (
  data: Record<string, string>,
): NotificationTarget['extras'] => {
  const weekStart = data['weekStart'];
  const weekEnd = data['weekEnd'];

  if (!weekStart || !weekEnd) {
    return undefined;
  }

  return { queryParams: { weekStart, weekEnd } };
};

/**
 * Reads the surface a notification talks about out of its payload.
 *
 * Returns `undefined` for a type this app does not route, and for a payload
 * missing the id its route needs. Both are bounded outcomes: the user stays
 * where they are instead of being sent to a half-built route or to a page the
 * notification never mentioned.
 *
 * `userUid` is the recipient, needed only where the same payload reaches
 * several people and the route depends on which one tapped it.
 */
export const toNotificationTarget = (
  data: Record<string, string> | undefined,
  userUid: string | undefined,
): NotificationTarget | undefined => {
  if (!data?.['type']) {
    return undefined;
  }

  switch (data['type']) {
    case 'NEW_BITE':
    case 'NEW_BITE_REVIEW':
    case 'NEW_BITE_LIKE':
    case 'BITE_TAGGED':
      return data['biteId']
        ? { commands: [PATH.BITE, data['biteId']] }
        : undefined;

    case 'BITE_CONTENT_REFUSED':
      // A refused edit was put back, so the Bite is worth opening; a refused
      // new Bite was removed and its payload names none (issue #1610).
      return data['biteId']
        ? { commands: [PATH.BITE, data['biteId']] }
        : undefined;

    case 'NEW_REVIEW_REPLY':
      // The reply is one message inside one conversation under the Bite, and
      // the compartment can hold many. Carrying the thread along lets the page
      // open and mark the right one instead of dropping the reader at the top
      // of the list (issue #1283).
      return data['biteId']
        ? {
            commands: [PATH.BITE, data['biteId']],
            extras: data['threadId']
              ? { queryParams: { threadId: data['threadId'] } }
              : undefined,
          }
        : undefined;

    case 'NEW_FOLLOWER':
      return data['followerUid']
        ? { commands: [PATH.PROFILE, data['followerUid']] }
        : undefined;

    case 'FOLLOW_REQUEST':
      // The owner answers the request on their follow-requests page, which
      // lists every pending one, so the requester is not needed to get there
      // (issue #2166).
      return { commands: [PATH.FOLLOW_REQUESTS] };

    case 'FOLLOW_REQUEST_ACCEPTED':
      // The requester now follows the owner, so the owner's profile is open
      // to them (issue #2166).
      return data['ownerUid']
        ? { commands: [PATH.PROFILE, data['ownerUid']] }
        : undefined;

    case 'RESTAURANT_NEW_FOLLOWER':
      // The restaurant's own page, which needs no Bite (issues #2318, #2320).
      return data['restaurantId']
        ? { commands: [PATH.RESTAURANT, data['restaurantId']] }
        : undefined;

    case 'DIETARY_LABEL_DISPUTED':
    case 'DIETARY_LABEL_REMOVED':
      // Told to a restaurant's owners (issue #2198); its page is where the
      // menu and its labels are.
      return data['restaurantId']
        ? { commands: [PATH.RESTAURANT, data['restaurantId']] }
        : undefined;

    case 'BITE_DIETARY_LABEL_DISPUTED':
      // Told to a Bite's creator once diners' disputes mark one of its labels
      // (issue #2414); the Bite is where they keep or remove it.
      return data['biteId']
        ? { commands: [PATH.BITE, data['biteId']] }
        : undefined;

    case 'LEADERBOARD_RANK_CHANGE':
      // A Bite's move on the Most liked board opens that tab (issue #2028).
      return data['board'] === 'mostLiked'
        ? {
            commands: [PATH.LEADERBOARD],
            extras: { queryParams: { board: 'mostLiked' } },
          }
        : { commands: [PATH.LEADERBOARD] };

    case 'WEEKLY_AWARD': {
      // The week's result opens the frozen standings it was won in (#2031).
      const board = data['board'];

      return board === 'lastWeek' || board === 'mostLikedLastWeek'
        ? {
            commands: [PATH.LEADERBOARD],
            extras: { queryParams: { board } },
          }
        : { commands: [PATH.LEADERBOARD] };
    }

    case 'NEW_COUNTRY_BADGE':
      // The badge lives on the profile of whoever earned it. The same payload
      // reaches the achiever and their followers, so the achiever is sent to
      // their own profile page rather than to a read-only view of themselves.
      if (!data['userId']) {
        return undefined;
      }

      return data['userId'] === userUid
        ? { commands: [PATH.MY_PROFILE] }
        : { commands: [PATH.PROFILE, data['userId']] };

    case 'YEAR_RECAP_READY':
      // Which year is open is the recap's own question to the backend, so the
      // payload's year is not needed to get there (issue #2540).
      return { commands: [PATH.YEAR_RECAP] };

    case 'WEEKLY_BITE_SUMMARY':
      // The summary counts one specific week, so carry its bounds into the page
      // instead of dropping the user on the home feed. Older payloads have no
      // bounds; the page then falls back to the previous week.
      return {
        commands: [PATH.WEEKLY_BITES],
        extras: toWeekRangeOptions(data),
      };

    default:
      return undefined;
  }
};
