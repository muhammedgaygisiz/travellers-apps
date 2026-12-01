import { CallableRequest, HttpsError } from 'firebase-functions/https';

/**
 * The guard is deliberately free of the Firebase Admin SDK.
 *
 * `firebase-admin/auth` pulls in `jose`, which ships as ESM only, and every
 * spec that reaches a module importing it has to mock the SDK or fail to parse
 * under ts-jest. This module is imported by every operator callable, so the
 * writer that does need the SDK lives next to its own callable in
 * `users/set-user-roles.ts` instead. Keep it that way: the alternative is a
 * mock in every callable's spec, added only after CI fails.
 */

/**
 * The roles BiteTribe grants to an account beyond "is signed in".
 *
 * This list is deliberately duplicated from `libs/common/utils/src/lib/user-role.ts`
 * rather than imported. The Functions project compiles with its own
 * `tsconfig.json` whose `rootDir` is `src` and which carries none of the
 * workspace path mappings, so it cannot reach a library. The duplication is the
 * existing shape of every shared constant in this project; the two lists have
 * to be changed together.
 */

/**
 * The role a table guest holds (GitHub issue #1629).
 *
 * Decided on 20 September 2026: the anonymous session a scanned table code
 * mints **is** a role, and `RD-UR-1`'s test - a role is grantable and
 * revocable - is narrowed rather than kept. What grants this one is the scan:
 * `startTableSession` writes the claim on the anonymous account it just
 * admitted, and nothing else ever writes it. `setUserRoles` refuses it
 * outright, which is why {@link GRANTABLE_ROLES} exists beside the list below:
 * an operator picking roles in the admin app is picking from the ones that an
 * operator can actually give.
 *
 * It grants nothing. Every gate in the product reads what a caller *is not*:
 * `requireMember` refuses an anonymous sign-in provider and `isMember()` in
 * `firestore.rules` does the same, both independently of this claim
 * (`RD-TS-40`). What the claim buys is that a table guest is nameable - in the
 * admin and business session views, in a token somebody is reading, and in the
 * use case's `Actors`, which admits roles and now has one to admit.
 */
/**
 * The role that may publish a BiteTrail (GitHub issue #2328).
 *
 * Granted and revoked by an Operator in the admin app, like `business`, and it
 * combines with any other grantable role: a restaurant owner or an operator
 * may also be a creator. It opens the Bite Creator app and, in
 * `firestore.rules`, the creation of a `/biteTrails` document. It gates
 * creation only - a trail its owner made before the role existed stays
 * readable, listed, and the owner's to edit or delete.
 */
export const BITE_TRIBE_ROLES = [
  'admin',
  'business',
  'staff',
  'tableGuest',
  'creator',
] as const;

export type BiteTribeRole = (typeof BITE_TRIBE_ROLES)[number];

/** The roles an operator may grant. The table guest's is written by a scan. */
export const GRANTABLE_ROLES = BITE_TRIBE_ROLES.filter(
  (role) => role !== 'tableGuest',
);

/** The role a table guest holds, written by `startTableSession` and nothing else. */
export const TABLE_GUEST_ROLE = 'tableGuest';

/**
 * The custom-claim key the roles are stored under.
 *
 * Firebase caps the whole custom-claim payload at 1000 bytes and reserves a
 * fixed set of claim names, so the roles live in one array under one key.
 */
export const ROLES_CLAIM = 'roles';

export const isBiteTribeRole = (value: unknown): value is BiteTribeRole =>
  typeof value === 'string' &&
  (BITE_TRIBE_ROLES as readonly string[]).includes(value);

/**
 * Reads the roles out of a verified ID token.
 *
 * `request.auth.token` is the decoded token Firebase has already verified, so
 * what it says about the caller is trustworthy in a way the client's own claim
 * to a role is not.
 */
export const rolesOf = (request: CallableRequest<unknown>): BiteTribeRole[] => {
  const raw = request.auth?.token?.[ROLES_CLAIM];

  return Array.isArray(raw) ? raw.filter(isBiteTribeRole) : [];
};

export const hasRole = (
  request: CallableRequest<unknown>,
  role: BiteTribeRole,
): boolean => rolesOf(request).includes(role);

/**
 * Rejects any caller that does not hold `role`, and returns the caller's uid.
 *
 * The two failures are separated on purpose: `unauthenticated` means "sign in",
 * `permission-denied` means "signing in will not help". Collapsing them into
 * one would send a business account that reached an admin callable back through
 * a login it has already completed.
 *
 * The message names the role rather than the operation. A callable is reached
 * by our own apps, so there is nothing to withhold from the caller — unlike the
 * *login* refusal, which is deliberately generic so a rejected account cannot
 * learn which role guards the app (see `Architecture - Auth`).
 */
export const requireRole = (
  request: CallableRequest<unknown>,
  role: BiteTribeRole,
): string => {
  if (!request.auth) {
    throw new HttpsError(
      'unauthenticated',
      'You must be signed in to perform this operation.',
    );
  }

  if (!hasRole(request, role)) {
    throw new HttpsError(
      'permission-denied',
      `This operation requires the ${role} role.`,
    );
  }

  return request.auth.uid;
};

/**
 * Rejects any caller that is not a BiteTribe operator.
 *
 * Kept as its own name rather than folded into {@link requireRole}: it is what
 * every operator callable calls, it is what `callable-authorization.spec.ts`
 * greps for to prove an operator endpoint is guarded, and "requires admin" is
 * the claim being made at each of those call sites.
 */
export const requireAdmin = (request: CallableRequest<unknown>): string =>
  requireRole(request, 'admin');

/**
 * Rejects any caller that does not hold the business role.
 *
 * Nothing calls this yet, and it exists because nothing *could*: until now the
 * only guard was `requireAdmin`, so a callable acting for a restaurant had no
 * way to check that its caller was one. `'business'` appeared in this project
 * only in the role list and in deny tests. Its first caller is the staff
 * management callable in issue #1537, which needs a business caller and must
 * not be reachable by every signed-in account.
 *
 * **`requireAdmin` is not a superset of this, and must not become one.** The
 * two roles are not a hierarchy (issue #1164, settled by `RD-UR-6` on the
 * `User Roles` SSOT page): an operator reaches a restaurant through its own
 * admin-app surfaces and the `admin` clause in `firestore.rules`, never by
 * being admitted where a restaurant owner is expected. A callable that accepts
 * either role is a callable that cannot say which one acted.
 */
export const requireBusiness = (request: CallableRequest<unknown>): string =>
  requireRole(request, 'business');

/**
 * Rejects any caller that holds none of `roles`, and returns the caller's uid.
 *
 * The one-role {@link requireRole} covers the common case, where a callable
 * belongs to exactly one audience. This covers the other one: an action a
 * restaurant performs on its own data that an operator must also be able to
 * perform, so that a restaurant which locks itself out has a way back
 * (issue #1537).
 *
 * **It is not a hierarchy, and it must not be read as one.** The roles named at
 * a call site are alternatives, and the callable still has to decide what each
 * of them is allowed to reach - `RD-UR-6` gives the operator every restaurant
 * and the restaurant owner only the ones it holds. Anything that treats
 * "admitted" as "authorised" has skipped the half of the decision this helper
 * deliberately does not make.
 */
export const requireAnyRole = (
  request: CallableRequest<unknown>,
  ...roles: BiteTribeRole[]
): string => {
  if (!request.auth) {
    throw new HttpsError(
      'unauthenticated',
      'You must be signed in to perform this operation.',
    );
  }

  const held = rolesOf(request);

  if (!roles.some((role) => held.includes(role))) {
    throw new HttpsError(
      'permission-denied',
      `This operation requires one of these roles: ${roles.join(', ')}.`,
    );
  }

  return request.auth.uid;
};

/**
 * Whether the caller signed in anonymously (GitHub issue #1565).
 *
 * The only thing in BiteTribe that mints an anonymous session is a phone that
 * scanned a table QR code (issue #1101), so this is "the caller is a table
 * guest" spelled as what the verified token actually says. It is read off
 * `firebase.sign_in_provider` rather than from the absence of a `/users`
 * document, because the token is already in hand and the document is a read -
 * the same trade `isMember()` in `firestore.rules` makes, and for the same
 * reason. `RD-TS-40`.
 */
export const isAnonymousSession = (
  request: CallableRequest<unknown>,
): boolean => request.auth?.token?.firebase?.sign_in_provider === 'anonymous';

type MemberCallableRequest<T> = CallableRequest<T> & {
  auth: NonNullable<CallableRequest<T>['auth']>;
};

/**
 * Rejects a caller that is signed out, and a caller that is only a table guest.
 *
 * `authenticated` used to mean "carries a uid", which stopped being the same
 * thing as "has a BiteTribe account" the moment issue #1101 handed a uid to
 * anybody who could photograph a sticker. Nineteen callables were written on
 * the old reading, four of them spending billed Google Maps quota and three
 * acting on an account a guest does not have. `RD-TS-38`.
 *
 * The signed-out message is the caller's own, because it is shown to a person
 * who can act on it - "sign in and try again" - while the guest refusal is one
 * message everywhere: a table guest reaching a member surface is a bug in the
 * app rather than something the guest can fix.
 *
 * It is an assertion rather than a function returning the uid, unlike
 * {@link requireRole}, so that a callable keeps the narrowing its inline
 * `if (!request.auth)` gave it and can go on reading `request.auth.token`.
 */
export function requireMember<T>(
  request: CallableRequest<T>,
  signedOutMessage: string,
): asserts request is MemberCallableRequest<T> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', signedOutMessage);
  }

  if (isAnonymousSession(request)) {
    throw new HttpsError(
      'permission-denied',
      'This operation requires a BiteTribe account.',
    );
  }
}
