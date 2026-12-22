import { logger } from 'firebase-functions';
import { CallableRequest } from 'firebase-functions/https';
import { BiteTribeRole, rolesOf } from './roles';

/**
 * The audit trail for operator actions is Cloud Logging, by decision: there is
 * no in-app record and none is planned at this scale (epic #1471).
 *
 * That decision only holds if the logs are usable, and a log you have to read
 * three different ways is not an audit trail. Before issue #1477 the eight
 * operator callables carried three shapes between them — `callerUid`,
 * `requestedBy` and `uid` all meant the actor, `verifyRestaurantCandidate` and
 * `clusterRestaurantCandidateForBite` recorded no actor at all — so neither
 * "what did we do to this account" nor "what did this operator do" had an
 * answer that did not depend on who wrote the callable.
 *
 * This module is that one shape. Every operator callable logs through it, and
 * `src/__specs__/operator-action-logging.spec.ts` fails the build when one
 * does not.
 */

/**
 * The operator actions that exist.
 *
 * The name is the callable's exported name, because that is what an operator
 * triggered and what every other list in this project — the authorization
 * classification, the admin app's call sites — already keys on.
 *
 * The union is deliberate rather than a free-form string: a query per action
 * needs the set of actions to be knowable, and adding a member is the one line
 * of review that says "this is a new thing we can do to an account".
 *
 * **Five of them are not operator actions**, and they are here on purpose.
 * `addRestaurantStaff` and `removeRestaurantStaff` are performed by a
 * restaurant owner as well as by an operator (issue #1537), and they change
 * what an account may do just as `setUserRoles` does. `issueTableQrTokens`,
 * `rotateTableQrToken` and `rotateTableQrTokens` are the same kind of action on
 * a restaurant rather than on an account (issues #1086 and #1107): a rotation
 * invalidates every code printed for a table - a whole room of them, in the
 * bulk case - so "who reprinted this and when" needs an answer. Giving any of them
 * a second log shape would mean "everything done to this restaurant" had two
 * answers, which is the thing issue #1477 removed. `callerRoles` is what says
 * which kind of caller acted, and it is already on every entry.
 */
export const OPERATOR_ACTIONS = [
  'addRestaurantStaff',
  'answerDietaryLabelApproval',
  'answerDietaryLabelRemoval',
  'assignRestaurantOwner',
  'backfillBiteAddress',
  'backfillBiteImageStatus',
  'backfillFollowerAcceptance',
  'backfillMenuItemIds',
  'backfillReviewTimestamps',
  'backfillTimelines',
  'clusterRestaurantCandidateForBite',
  'deleteBiteAsOperator',
  'dismissBiteReports',
  'dismissReviewReports',
  'dismissUnlinkedBite',
  'dismissUserReports',
  'hideReviewAsOperator',
  'imageModerationBackfill',
  'issueTableQrTokens',
  'linkBiteToMenuItem',
  'linkBiteToRestaurant',
  'migrateDietaryVotesToDisputesOnly',
  'migrateRestaurantOwnerIds',
  'openYearRecap',
  'rebuildBiteCountries',
  'recomputeMenuItemStats',
  'removeRestaurantStaff',
  'requestDietaryLabelRestoration',
  'revokeRestaurantOwner',
  'saveLandingPage',
  'saveMenuDietaryLabels',
  'saveRestaurantDietaryStatements',
  'rotateTableQrToken',
  'rotateTableQrTokens',
  'sendNewVersionNotification',
  'setLandingPageStatus',
  'setUserBlocked',
  'setUserRoles',
  'setUserSubscriptionTier',
  'unpublishBlogPostAsOperator',
  'verifyRestaurantCandidate',
] as const;

export type OperatorAction = (typeof OPERATOR_ACTIONS)[number];

/**
 * What the action was performed on.
 *
 * The type is separate from the id because the id alone does not say what it
 * identifies, and an operator reading the trail of an account needs to know
 * whether `abc123` was the account or a Bite that happened to share a prefix.
 */
export type OperatorTargetType =
  | 'appInstallation'
  | 'bite'
  /** A creator's blog post (issue #2398). */
  | 'blogPost'
  /** Diners' dietary votes, walked by the dispute-only migration (#2414). */
  | 'dietaryVote'
  /**
   * Stored photos across Bites, profiles, restaurants and Bite Trails, walked
   * by the image moderation backfill (issue #2143).
   */
  | 'image'
  | 'landingPage'
  | 'menu'
  | 'restaurant'
  | 'restaurantCandidate'
  | 'review'
  | 'table'
  | 'user'
  /** The year-end recap of one year, opened by an operator (issue #2551). */
  | 'yearRecap';

/**
 * `started` and `succeeded` bracket an action that does enough work to fail
 * halfway. A `started` with no matching `succeeded` is a crashed or timed-out
 * operator action, which is exactly the thing an audit trail should still show.
 *
 * `failed` exists for the caller that catches its own failure and wants it in
 * the trail. No callable does yet: a rejected operator action is already the
 * function's own error entry in the same logs, and wrapping every handler in a
 * try/catch would change what the callables do, which issue #1477 puts out of
 * scope.
 */
export type OperatorOutcome = 'started' | 'succeeded' | 'failed';

export interface OperatorActionLog {
  action: OperatorAction;
  targetType: OperatorTargetType;
  /**
   * The single account, Bite, candidate, review or table the action was
   * performed on.
   *
   * Omitted by an action that operates on a whole collection rather than on one
   * record — the review timestamp migration, the new-version announcement — so
   * that "which one" is absent rather than answered with something invented.
   */
  targetId?: string;
  outcome: OperatorOutcome;
  /**
   * Why the operator did it, where the action takes a reason.
   *
   * Required by `setUserSubscriptionTier`, because a manually granted Pro is
   * otherwise indistinguishable from a purchased one, and by
   * `assignRestaurantOwner` and `revokeRestaurantOwner`, because an ownership
   * change leaves no other record of why it happened. Absent elsewhere.
   */
  reason?: string;
  /**
   * Whatever else this particular action needs recorded: the roles written, the
   * tier before and after, the restaurant that was created.
   *
   * Nested under one key on purpose. Cloud Logging indexes `jsonPayload` paths,
   * so a per-action field promoted to the top level would compete with the
   * fields every action shares, and `jsonPayload.details.tier` is still a
   * query.
   */
  details?: Record<string, unknown>;
}

interface OperatorActionPayload extends Omit<OperatorActionLog, 'action'> {
  /**
   * The marker every operator action carries, holding the action name.
   *
   * One field is both "this entry is an operator action" and "which one", so
   * `jsonPayload.operatorAction:*` is the whole trail and
   * `jsonPayload.operatorAction="setUserRoles"` is one slice of it.
   */
  operatorAction: OperatorAction;
  /**
   * The operator who performed it, and the roles their verified ID token
   * carried at the time.
   *
   * `callerUid` keeps the name `setUserRoles` and `setUserSubscriptionTier`
   * already wrote, so entries from before issue #1477 answer the same query.
   */
  callerUid: string;
  callerRoles: BiteTribeRole[];
}

/**
 * Records one operator action in the shape every operator action shares.
 *
 * The actor is read off the request rather than passed in, so it cannot be
 * forgotten, and cannot be anything other than the identity Firebase verified.
 * Call this after the guard — `requireAdmin`, or `requireAnyRole` for the two
 * staff actions — which is what guarantees `request.auth` exists.
 *
 * The fields are structured rather than interpolated into the message. Cloud
 * Logging indexes `jsonPayload` fields, so `jsonPayload.targetId="abc"` is a
 * query and the same value inside a formatted string is a substring scan.
 */
export const logOperatorAction = (
  request: CallableRequest<unknown>,
  { action, ...rest }: OperatorActionLog,
): void => {
  const payload: OperatorActionPayload = {
    operatorAction: action,
    callerUid: request.auth?.uid ?? '',
    callerRoles: rolesOf(request),
    ...rest,
  };

  logger.info(`operator action: ${action} ${rest.outcome}`, payload);
};
