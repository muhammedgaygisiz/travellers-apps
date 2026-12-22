import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Authentication is not authorization, and a callable is the one place where
 * the difference is invisible from the outside: it runs with admin credentials,
 * so no Firestore rule constrains what it does. Until issue #1472 only the two
 * callables written after the role existed checked it, and
 * `verifyRestaurantCandidate` - the callable that creates a restaurant - would
 * run for any BiteTribe account that found it.
 *
 * The fix is one line per callable, so the durable part is this list. Every
 * HTTP endpoint in the functions source has to be named here with the decision
 * that was made about it, and the decision has to match what the source does.
 * A new callable fails the build until someone classifies it.
 */

type Access =
  /** Requires the `admin` role: a BiteTribe operator action. */
  | 'operator'
  /**
   * Requires `business` or `admin`, and then decides for itself which
   * restaurants that reaches.
   *
   * The second half is the part a classification cannot check, so this class
   * is deliberately narrow: it is for a callable that acts on one restaurant
   * and reads the authority off `Restaurant.ownerUserIds` (issue #1537). An
   * operator is admitted alongside the owner by `RD-UR-6`, and that is a
   * decision per callable rather than a property of the `business` role.
   */
  | 'restaurantAuthority'
  /**
   * Requires `staff`, `business` or `admin`, and then decides for itself which
   * restaurant that reaches (issue #1092).
   *
   * A wider door than `restaurantAuthority`, onto a narrower room. It is the
   * only class a `staff` account may enter, and what lies behind it is live
   * table state: a host seats and frees tables and cannot touch the floor plan,
   * the QR codes or the staff list. A staff account reaches its restaurant
   * through `/restaurantStaff/{uid}` and never through the role alone, which is
   * the same pair `worksAt()` in `firestore.rules` checks.
   */
  | 'staffAuthority'
  /**
   * Requires a BiteTribe account, and does the same thing for every one of
   * them.
   *
   * It was called `authenticated` until issue #1565, and the rename is the
   * decision: `request.auth != null` stopped meaning "has an account" when
   * issue #1101 gave a uid to every phone that scanned a table QR code, and
   * nineteen callables written on the old reading were reachable by one -
   * four of them spending billed Google Maps quota. `requireMember` is what
   * this class asserts, and `RD-TS-38` is why.
   */
  | 'member'
  /**
   * Requires a session of any kind, an anonymous table guest included.
   *
   * The four callables of the QR ordering flow, and the only ones for which a
   * guest session is enough. What the door opens onto is one document named
   * after the caller's own uid: none of them takes a `guestUserId`, and the
   * restaurant, table and visit all come off a token the caller had to hold.
   */
  | 'anySession'
  /**
   * Requires the `creator` role (issue #2328), and then acts on the caller's
   * own documents only. Publishing a blog post (issue #2400) is the first: the
   * role gates what goes public, as it gates creating a BiteTrail in the rules.
   */
  | 'creator'
  /** Deliberately reachable without a session. */
  | 'public';

const ACCESS_BY_ENDPOINT: Record<string, Access> = {
  // Publishing the caller's own blog post (issue #2400).
  publishBlogPost: 'creator',

  // Operator actions. Each one writes or spends on behalf of the whole
  // product, and each is reachable only from the admin app.
  assignRestaurantOwner: 'operator',
  backfillBiteAddress: 'operator',
  backfillBiteImageStatusCallable: 'operator',
  // Stamps acceptedAt on every private profile's followers (issue #2168).
  backfillFollowerAcceptanceCallable: 'operator',
  migrateDietaryVotesToDisputesOnlyCallable: 'operator',
  // Fills the timelines of follows made before the timeline (issue #2386).
  backfillTimelinesCallable: 'operator',
  backfillMenuItemIdsCallable: 'operator',
  // Checks every photo stored before the image check (issue #2143).
  imageModerationBackfillCallable: 'operator',
  migrateRestaurantOwnerIdsCallable: 'operator',
  backfillReviewTimestampsCallable: 'operator',
  clusterRestaurantCandidateForBite: 'operator',
  // Rebuilds meta/biteCountries from every Bite (issue #1893).
  rebuildBiteCountriesCallable: 'operator',

  // Rebuilding every dish's Bite count and rating from the Bites themselves
  // (issue #1113). `operator`, because it rewrites an aggregate over every
  // account's Bites - the repair the incrementing triggers beside it cannot
  // do, and the kind of thing that should leave a name in the operator log.
  recomputeMenuItemStatsAsOperator: 'operator',
  deleteBiteAsOperator: 'operator',

  // City landing pages (issue #1490). Operator-only because what they write
  // is public marketing content on bitetribe.app, and the business app must
  // not reach them: a restaurant curating the list it appears on is a
  // conflict of interest.
  listLandingPages: 'operator',
  previewLandingPage: 'operator',
  saveLandingPage: 'operator',
  setLandingPageStatus: 'operator',

  // The report queue (issue #1608): reading the open reports, and closing
  // them when the Bite stays up. Reports are readable by an operator only,
  // and who filed one is not something any other account may learn.
  dismissBiteReports: 'operator',
  listBiteReports: 'operator',
  // The same queue for profiles (issue #1829), on the same terms.
  dismissUserReports: 'operator',
  listUserReports: 'operator',
  // The review report queue (issue #2117), on the same terms.
  dismissReviewReports: 'operator',
  // The labels a restaurant at the strike limit asked to publish, and the
  // operator's answer to each (issue #2198).
  listDietaryLabelApprovals: 'operator',
  answerDietaryLabelApproval: 'operator',
  // Removed dietary labels, restored or confirmed with a reason (issue #2199).
  listDietaryLabelRemovals: 'operator',
  answerDietaryLabelRemoval: 'operator',
  hideReviewAsOperator: 'operator',
  listReviewReports: 'operator',
  listUsersWithRoles: 'operator',
  revokeRestaurantOwner: 'operator',
  sendNewVersionNotification: 'operator',
  // Opens the year-end recap on every member's home page (issue #2551).
  openYearRecap: 'operator',
  setUserBlocked: 'operator',
  setUserRoles: 'operator',
  setUserSubscriptionTier: 'operator',
  verifyRestaurantCandidate: 'operator',

  // A restaurant acting on its own staff, and an operator acting on any
  // restaurant's. Not `operator`: widening those callables to `admin` only
  // would put a restaurant back on a support conversation for every hire.
  addRestaurantStaff: 'restaurantAuthority',
  listRestaurantStaff: 'restaurantAuthority',
  removeRestaurantStaff: 'restaurantAuthority',

  // A restaurant printing and reprinting the QR codes of its own tables
  // (issue #1086). Same shape and same reason: an owner who has to open a
  // support ticket to replace a photographed code will keep using the
  // photographed code.
  issueTableQrTokens: 'restaurantAuthority',
  rotateTableQrToken: 'restaurantAuthority',
  // A restaurant's dietary statements and checked note (issue #2194).
  saveRestaurantDietaryStatements: 'restaurantAuthority',
  // A menu's dietary labels, the only way a client changes them (issue #2198).
  saveMenuDietaryLabels: 'restaurantAuthority',
  // A restaurant asks for a removed dietary label back (issue #2199).
  requestDietaryLabelRestoration: 'restaurantAuthority',

  // Replacing the codes of a whole room in one action (issue #1107). The same
  // door as the single rotation and deliberately *not* the `staffAuthority`
  // that clears the anomaly row prompting it: every other action on those
  // screens moves something on a floor and is undone by moving it back, and
  // this one invalidates a printed sticker.
  rotateTableQrTokens: 'restaurantAuthority',

  // An owner linking a guest's Bite to a dish on their own menu, or marking it
  // as not on the menu (issue #2216). The Bite rules stay closed to owners, so
  // this guard and the ownership check behind it are the whole authority.
  linkBiteToMenuItem: 'restaurantAuthority',

  // An owner of a mobile vendor finding, linking and dismissing earlier Bites
  // that name it (issue #2346). Each checks that the caller holds the
  // restaurant and that it is mobile; the Bite rules stay closed to owners.
  listUnlinkedBitesForRestaurant: 'restaurantAuthority',
  linkBiteToRestaurant: 'restaurantAuthority',
  dismissUnlinkedBite: 'restaurantAuthority',

  // A restaurant operating its own dining room during service (issue #1092).
  // Not `restaurantAuthority`: the caller is usually a host rather than the
  // account the restaurant is assigned to, and requiring `business` here would
  // mean the owner's own login being passed round the floor.
  transitionTableState: 'staffAuthority',

  // Moving an order along the kitchen's own lifecycle (issue #1105). The same
  // door as a table transition and for the same reason: whoever is working the
  // pass presses Accept, and that is a host or a chef rather than the account
  // the restaurant is assigned to.
  transitionTableOrderStatus: 'staffAuthority',

  // Walking a party to another table while keeping its visit (issue #1095).
  // Same door and same room: it is the host's job, and it writes live state
  // and the visit that hangs from it and nothing else.
  moveTableVisit: 'staffAuthority',

  // Clearing the signal a guest raised from their table (issue #1106). The
  // same door again: answering a table is the job of whoever is on the floor,
  // and the callable decides for itself which restaurant each caller reaches.
  acknowledgeTableAssistance: 'staffAuthority',

  // Recording that the party paid the restaurant (issue #1110). The same door
  // as seating a table and moving an order, deliberately: operating a
  // restaurant during service is one permission, and a second list of who may
  // take payment would be free to disagree with who may close the visit it
  // belongs to. It writes a record rather than moving money - BiteTribe is
  // never in the money flow at a table (`ADR-0004`).
  settleTableVisit: 'staffAuthority',

  // Clearing a row saying a table's code is being worked on (issue #1107).
  // The same door again: the rows sit on the screens the floor is already
  // being read from, and a second list of who may clear one would be free to
  // disagree with who may answer a table.
  dismissScanAnomaly: 'staffAuthority',

  // Consumer and business app paths. Each acts for the caller, or reads data
  // every signed-in account may read, so requiring `admin` here would break
  // the consumer app.
  blockUser: 'member',
  // Taking the caller's own blog post offline (issue #2400). `member`, not
  // `creator`: like a BiteTrail, an owner may take down what it published
  // whatever role it holds now.
  unpublishBlogPost: 'member',
  unpublishBlogPostAsOperator: 'operator',
  // The four follow-request callables (issue #2163). Each acts only on a
  // request the caller is a party to, named by the caller's own uid.
  requestFollow: 'member',
  withdrawFollowRequest: 'member',
  acceptFollowRequest: 'member',
  declineFollowRequest: 'member',
  // The caller's own pending requests (issue #2165), read by the caller's uid.
  listFollowRequests: 'member',
  checkDisplayNameAvailability: 'member',
  // Spends billed Vertex AI quota for the caller's own Bite form (issue #2030),
  // so a table guest's anonymous session is not enough.
  generateBiteDescription: 'member',
  // Spends billed Vertex AI quota on a cache miss (issue #2106), and its
  // allowance is per account, which an anonymous uid would reset at will.
  explainBite: 'member',
  claimDisplayName: 'member',
  // The content-checked write paths of issue #1610, and the review delete of
  // issue #2116: each acts on the caller's own Bite, review or profile only.
  checkBiteContent: 'member',
  saveReview: 'member',
  editReview: 'member',
  deleteReview: 'member',
  updateProfileText: 'member',
  countUsers: 'member',
  deleteOwnAccount: 'member',
  getCurrencyByPosition: 'member',
  getPlaceDetails: 'member',
  loadBitesByLocation: 'member',
  loadLeaderboard: 'member',
  loadWeeklyBites: 'member',
  // A signed-in account reporting a Bite (issue #1608). `member` rather than
  // `anySession`: a table guest has no Bite surface to report from, and a
  // report is weighed by who filed it, which an anonymous uid cannot answer.
  reportBite: 'member',
  // A signed-in account reporting a profile (issue #1829), for the same
  // reasons as `reportBite`.
  reportUser: 'member',
  // A signed-in account reporting a review or reply (issue #2117), for the
  // same reasons as `reportBite`.
  reportReview: 'member',
  // A diner confirming or disputing a dietary label (issue #2197). A vote is
  // weighed by who cast it, so a table guest's anonymous uid cannot cast one.
  voteDietaryLabel: 'member',
  // A tagged user taking themselves off a Bite (issue #1920). Acts for the
  // caller alone, and a table guest is never tagged.
  removeSelfFromBiteTags: 'member',
  resendEmailVerification: 'member',
  searchBites: 'member',
  searchBitesByCity: 'member',
  searchBitesByCountry: 'member',
  searchNearbyPlaces: 'member',
  searchPlaces: 'member',
  searchRestaurants: 'member',
  searchUsers: 'member',
  suggestPeopleToFollow: 'member',
  syncEmailVerificationStatus: 'member',
  // Hands out the caller's own `first_bite_created` event (issue #2382).
  claimFirstBiteActivation: 'member',
  unblockUser: 'member',
  updateLastSeen: 'member',
  updateUserMetadata: 'member',

  // A guest attaching to, or leaving, the party at a table they scanned
  // (issue #1101). `authenticated` rather than `public`, and the only two
  // callables for which an *anonymous* session is enough: a session has to
  // belong to somebody, or the guest's phone could not read it back through
  // the rules and `linkWith*` could not turn it into an account later without
  // the session changing hands. What the door opens onto is one document named
  // after the caller's own uid - neither callable takes a `guestUserId`, and
  // the restaurant, table and visit all come from a token the caller had to
  // hold, checked against the twelve rules of issue #1100.
  startTableSession: 'anySession',
  leaveTableSession: 'anySession',

  // A guest sending the order they built to the kitchen (issue #1103). The
  // same door and the same reason: the session it writes against is named
  // after the caller's own uid, the visit comes off that session, the table
  // comes off that visit, and every price comes off the restaurant's own menu.
  // There is nothing in the request a caller could choose that would reach
  // another party's dinner.
  submitTableOrder: 'anySession',

  // A guest asking for a waiter or for the bill (issue #1106). The fourth
  // callable an anonymous session is enough for, and the narrowest of them:
  // the request carries a restaurant, the table the caller scanned and one of
  // two kinds, and everything else - the visit, the table the marker is drawn
  // on, who asked - comes off the session named after the caller's own uid.
  requestTableAssistance: 'anySession',

  // A guest reading what their table owes (issue #1110). `anySession` for the
  // reason the request above is: everything it answers with - the visit, the
  // orders, the table the party is at now - comes off the session named after
  // the caller's own uid, and an anonymous account is what most guests hold.
  // It is the widest *read* a guest gets, and deliberately still not a
  // Firestore query: `RD-TS-12` keeps the visit unlistable, and this proves
  // the membership the rules cannot.
  readTableVisitBill: 'anySession',

  // A guest reading what they ate after the meal (issue #1111). `anySession`
  // for the reason the bill is: it answers with a document filed under the
  // caller's own uid, and an anonymous account is what most guests hold. The
  // retention rule an unregistered guest is held to - the session that
  // produced the summary must not have gone idle - is applied inside, because
  // `firestore.rules` cannot compute it against a per-restaurant timeout.
  readVisitSummary: 'anySession',

  // The same account's list of past meals (issue #1111). Also `anySession`,
  // and it answers an anonymous caller with an empty list rather than a
  // refusal: a guest who never registered has the one meal they are sitting
  // at, and reaches it from the screen they are on.
  listVisitSummaries: 'anySession',

  // A guest asking for their summary by mail (issue #1111). `anySession`, and
  // bounded by something a caller cannot mint: one send per visit, stamped on
  // the guest's own summary (`RD-TS-48`). An anonymous account is free and
  // unlimited (`RD-TS-4`), so a per-guest rate limit would bucket an attacker
  // holding one throwaway uid per request by nothing; a visit exists only
  // because staff seated a party and closed it.
  emailVisitSummary: 'anySession',

  // A guest who registered during the meal, asking for the `/users` document a
  // member has (issue #1657). `anySession` and not `member`, which looks the
  // wrong way round until the order of events is read: the account is a member
  // by the time it calls, and the token in its hand still says `anonymous`
  // until it refreshes. The callable reads what Firebase Auth holds rather
  // than what the token claims, and acts on the caller's own uid.
  upgradeGuestAccount: 'anySession',

  // Moving a meal from the anonymous account that ordered it onto the account
  // the guest signed into (issue #1658). `member`, unlike the upgrade beside
  // it: the caller here is by definition the account being signed *into*, and
  // the anonymous half of the pair is proved by a verified ID token rather
  // than by the session the call arrives on.
  claimTableVisit: 'member',

  // The redirect target of a shared Bite link. It is opened by whoever was
  // sent the link, which is the point of sharing one.
  handleSharedLinkToBite: 'public',

  // The one download link that belongs in a post, a story or a QR code
  // (issue #1628). Public for the same reason and more so: it is read by people
  // who do not have the app yet, it reads nothing and writes nothing, and its
  // whole answer is a redirect to one of two store listings that are themselves
  // public.
  handleDownloadLink: 'public',

  // A published city landing page (issue #1489). Public because its readers
  // are search engines and people without an account, which is the point of
  // it. It reads one `landingPages` document with the Admin SDK, serves it
  // only when `published`, and writes nothing.
  renderCityPage: 'public',
  // Creators' published blog posts (issue #2397), public like the city pages.
  renderBlogPage: 'public',

  // The unsubscribe link in the new-user follow-up mail (issue #1707). Public
  // because the reader of a mail is not necessarily signed in anywhere. The
  // bearer is a random token issued with that one mail, never a uid, it can do
  // exactly one thing - set `productEmails: false` on the account it names -
  // and only a POST does it, so a scanner that opens the link changes nothing.
  handleEmailUnsubscribe: 'public',

  // The scan of a table QR code (issue #1100). Public because a guest at a
  // table has no BiteTribe account and may never want one, and the scan is
  // what establishes which restaurant they would be signing in to - so an
  // auth requirement here would make the account a precondition of finding
  // out whether the restaurant even takes orders at the table. It writes
  // nothing, and it assembles its answer field by field rather than handing
  // back the documents it read.
  resolveTableQrToken: 'public',

  // A restaurant's menu, read without an account (issue #1102). `public` for
  // the reason issues #370 and #371 state outright: the guest is reading a menu
  // on a phone, with no download and no sign-up. It writes nothing, and it
  // assembles both the restaurant and the menu field by field rather than
  // handing back the documents it read - the restaurant document carries
  // ownership and ordering configuration a reader is not entitled to.
  loadPublicMenu: 'public',
};

const FUNCTIONS_ROOT = join(__dirname, '..', 'functions');

/**
 * The shared guard the restaurant-authority endpoints reach `requireAnyRole`
 * through (issue #1086).
 *
 * Until then the guard was inline in `restaurant-staff.ts` and this file could
 * look for `requireAnyRole(` in the endpoint's own source. A second surface
 * asking the same question - may this caller act on this restaurant - made a
 * second copy of that answer the greater risk, so the decision was extracted
 * and the checks below follow it one hop.
 *
 * The hop is not a hole: `guards the shared restaurant authority with
 * requireAnyRole` asserts that the extracted module is itself the guard it
 * claims to be, so an endpoint calling it cannot be admitting anyone the
 * inline version would not have.
 */
const RESTAURANT_AUTHORITY_MODULE = join(
  FUNCTIONS_ROOT,
  'restaurants',
  'restaurant-authority.ts',
);

const RESTAURANT_AUTHORITY_GUARDS = [
  'requireAnyRole(',
  'requireRestaurantAuthority(',
];

/**
 * The staff-authority guard, in the same shared module and checked the same
 * way (issue #1092).
 *
 * It is deliberately a *different* function from `requireRestaurantAuthority`
 * rather than that one with a wider role list, because the two answer different
 * questions - may you configure this restaurant, and may you operate it during
 * service. One function taking a role list would put that difference in an
 * argument at each call site, and the call site that got it wrong would be the
 * one that handed a host the QR rotation. Naming them separately here is what
 * makes an endpoint that reaches for the wrong one visible.
 */
const STAFF_AUTHORITY_GUARDS = ['requireTableStateAuthority('];

interface Endpoint {
  name: string;
  file: string;
}

const listTypeScriptFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      return entry === '__specs__' ? [] : listTypeScriptFiles(path);
    }

    return entry.endsWith('.ts') ? [path] : [];
  });

/**
 * Finds the HTTP entry points a client can address. Firestore, storage, auth
 * and schedule triggers are left out: nothing a client sends reaches them, so
 * there is no caller to authorize.
 */
const findEndpoints = (file: string): Endpoint[] => {
  const source = readFileSync(file, 'utf8').replace(/\s+/g, ' ');
  const pattern =
    /export const ([A-Za-z0-9_$]+) *= *(?:onAppCheck|onCall|onRequest) *[<(]/g;

  return [...source.matchAll(pattern)].map((match) => ({
    name: match[1],
    file,
  }));
};

const sourceOf = (file: string): string => readFileSync(file, 'utf8');

describe('callable authorization', () => {
  const endpoints = listTypeScriptFiles(FUNCTIONS_ROOT).flatMap(findEndpoints);

  const named = (access: Access): Endpoint[] =>
    endpoints.filter(
      (endpoint) => ACCESS_BY_ENDPOINT[endpoint.name] === access,
    );

  it('finds the HTTP endpoints in the functions source', () => {
    expect(endpoints.length).toBeGreaterThan(20);
  });

  it('classifies every endpoint', () => {
    const unclassified = endpoints
      .filter((endpoint) => !ACCESS_BY_ENDPOINT[endpoint.name])
      .map((endpoint) => endpoint.name);

    expect(unclassified).toEqual([]);
  });

  it('names no endpoint that no longer exists', () => {
    const existing = new Set(endpoints.map((endpoint) => endpoint.name));
    const stale = Object.keys(ACCESS_BY_ENDPOINT).filter(
      (name) => !existing.has(name),
    );

    expect(stale).toEqual([]);
  });

  it('guards every operator endpoint with requireAdmin', () => {
    const unguarded = named('operator')
      .filter((endpoint) => !sourceOf(endpoint.file).includes('requireAdmin('))
      .map((endpoint) => endpoint.name);

    expect(unguarded).toEqual([]);
  });

  // The consumer app is the thing this test protects. A callable it depends on
  // that quietly starts requiring `admin` breaks the app for every user.
  it('requires no role of an endpoint the apps call as any signed-in user', () => {
    const overGuarded = [
      ...named('member'),
      ...named('anySession'),
      ...named('public'),
    ]
      .filter((endpoint) => sourceOf(endpoint.file).includes('requireAdmin('))
      .map((endpoint) => endpoint.name);

    expect(overGuarded).toEqual([]);
  });

  it('guards every restaurant-authority endpoint with requireAnyRole', () => {
    const unguarded = named('restaurantAuthority')
      .filter(
        (endpoint) =>
          !RESTAURANT_AUTHORITY_GUARDS.some((guard) =>
            sourceOf(endpoint.file).includes(guard),
          ),
      )
      .map((endpoint) => endpoint.name);

    expect(unguarded).toEqual([]);
  });

  it('guards every staff-authority endpoint with requireTableStateAuthority', () => {
    const unguarded = named('staffAuthority')
      .filter(
        (endpoint) =>
          !STAFF_AUTHORITY_GUARDS.some((guard) =>
            sourceOf(endpoint.file).includes(guard),
          ),
      )
      .map((endpoint) => endpoint.name);

    expect(unguarded).toEqual([]);
  });

  /**
   * The staff guard is the one place in this project where the `staff` role
   * reaches a write. If it ever stopped checking the association, the role
   * would become a key to every dining room in BiteTribe - the shape of hole
   * issue #1537 closed for the restaurant document.
   */
  it('scopes the staff authority to the caller association and not to the role', () => {
    const authority = sourceOf(RESTAURANT_AUTHORITY_MODULE);

    expect(authority).toContain('requireTableStateAuthority');
    expect(authority).toContain('RESTAURANT_STAFF_COLLECTION');
    expect(authority).toContain("hasRole(request, 'staff')");
  });

  it('guards the shared restaurant authority with requireAnyRole', () => {
    expect(sourceOf(RESTAURANT_AUTHORITY_MODULE)).toContain('requireAnyRole(');
  });

  /**
   * `requireAdmin` on one of these would take the restaurant owner off its own
   * staff surface and leave only the operator - which is the support
   * conversation issue #1537 exists to remove.
   */
  it('admits more than an operator on every restaurant-authority endpoint', () => {
    const operatorOnly = [
      ...named('restaurantAuthority'),
      ...named('staffAuthority'),
    ]
      .filter((endpoint) => sourceOf(endpoint.file).includes('requireAdmin('))
      .map((endpoint) => endpoint.name);

    expect(operatorOnly).toEqual([]);
  });

  /**
   * The boundary of issue #1565, asserted where a new callable will meet it.
   *
   * A `member` endpoint that forgets this guard is not visibly broken: it
   * works for every account that tests it, and is reachable by a uid anybody
   * can mint by photographing a sticker on a table. The four `anySession`
   * endpoints are asserted from the other side for the same reason - a guard
   * added there would refuse the guest the QR flow exists for, and the flow
   * would fail on a phone rather than in a test.
   */
  it('guards every creator endpoint with the creator role', () => {
    const unguarded = named('creator')
      .filter(
        (endpoint) =>
          !sourceOf(endpoint.file).includes("requireRole(request, 'creator')"),
      )
      .map((endpoint) => endpoint.name);

    expect(named('creator').length).toBeGreaterThan(0);
    expect(unguarded).toEqual([]);
  });

  it('guards every member endpoint with requireMember', () => {
    const unguarded = named('member')
      .filter((endpoint) => !sourceOf(endpoint.file).includes('requireMember('))
      .map((endpoint) => endpoint.name);

    expect(unguarded).toEqual([]);
  });

  it('admits an anonymous table guest on the table callables and the upgrade', () => {
    expect(
      named('anySession')
        .map((endpoint) => endpoint.name)
        .sort(),
    ).toEqual([
      'emailVisitSummary',
      'leaveTableSession',
      'listVisitSummaries',
      'readTableVisitBill',
      'readVisitSummary',
      'requestTableAssistance',
      'startTableSession',
      'submitTableOrder',
      'upgradeGuestAccount',
    ]);

    const guarded = named('anySession')
      .filter((endpoint) => sourceOf(endpoint.file).includes('requireMember('))
      .map((endpoint) => endpoint.name);

    expect(guarded).toEqual([]);
  });

  // `firebase-admin/auth` pulls in `jose`, which is ESM only, so a spec that
  // reaches a module importing it fails to parse under ts-jest unless it mocks
  // the SDK. Every operator callable imports the guard, so the guard importing
  // the SDK would put that mock in every one of their specs - and the failure
  // only shows up on a clean install, which is CI.
  it('keeps the guard free of the Firebase Admin SDK', () => {
    const guard = readFileSync(
      join(FUNCTIONS_ROOT, 'shared', 'roles.ts'),
      'utf8',
    );

    expect(guard).not.toMatch(/from 'firebase-admin\//);
  });

  it('rejects a request without a session on every non-public endpoint', () => {
    const unchecked = [
      ...named('operator'),
      ...named('restaurantAuthority'),
      ...named('staffAuthority'),
      ...named('member'),
      ...named('anySession'),
      ...named('creator'),
    ]
      .filter((endpoint) => {
        const source = sourceOf(endpoint.file);

        return (
          !source.includes('requireAdmin(') &&
          !source.includes("requireRole(request, 'creator')") &&
          ![...RESTAURANT_AUTHORITY_GUARDS, ...STAFF_AUTHORITY_GUARDS].some(
            (guard) => source.includes(guard),
          ) &&
          !source.includes('!request.auth') &&
          !source.includes('requireMember(')
        );
      })
      .map((endpoint) => endpoint.name);

    expect(unchecked).toEqual([]);
  });
});
