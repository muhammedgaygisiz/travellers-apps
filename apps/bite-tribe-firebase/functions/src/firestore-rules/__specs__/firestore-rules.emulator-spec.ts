import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  CollectionReference,
  DocumentData,
  DocumentReference,
  Firestore,
  Query,
} from 'firebase/firestore';

/**
 * The rules suite for `apps/bite-tribe-firebase/firestore.rules` (issue #1078).
 *
 * It runs against the Firestore emulator through
 * `npm run test:emulator` in `apps/bite-tribe-firebase/functions`, which starts
 * the emulator from `firebase.emulator-test.json` - the config that already
 * points at the real rules file.
 *
 * **Every protected collection has an allow case and a deny case**, because a
 * rules file is only half tested by proving it refuses things: a rule that
 * refuses everything passes every deny test and breaks the product. The allow
 * cases are written against the writes the apps actually make, so a rule that
 * is correct in the abstract and wrong about a real payload fails here rather
 * than in the app.
 *
 * Its own project id keeps it apart from the Admin SDK emulator specs, which
 * bypass rules and would otherwise share this database.
 */
const PROJECT_ID = 'bite-tribe-rules-tests';

const OPERATOR = 'operator-uid';
const OWNER = 'restaurant-owner-uid';
const OTHER_BUSINESS = 'other-business-uid';
const CONSUMER = 'consumer-uid';
const STRANGER = 'stranger-uid';

const OWNED_RESTAURANT = 'owned-restaurant';
const OWNED_MENU = 'owned-menu';
const FOREIGN_RESTAURANT = 'foreign-restaurant';
const FOREIGN_MENU = 'foreign-menu';
const LEGACY_MENU = 'legacy-menu';

const OWNED_ROOM = 'owned-room';
const OWNED_TABLE = 'owned-table';
const FOREIGN_ROOM = 'foreign-room';

/**
 * A table that already carries a QR token, kept apart from `OWNED_TABLE` so
 * that both halves of the `qrTokenId` rule have something real to act on: a
 * table with no token may not gain one from a client, and a table with one may
 * be saved back whole without losing it (issue #1086).
 */
const TOKENED_TABLE = 'tokened-table';

/**
 * The length a real token has, and deliberately nothing else about one.
 *
 * `generateTableQrToken` draws 26 characters of Crockford base32 at random, and
 * a fixture that looked like that is a fixture the repository's secret scanner
 * reports as a leaked credential - the correct behaviour from a scanner, and a
 * false alarm every reviewer afterwards has to dismiss. What a fixture here has
 * to be is 26 characters the rules accept as a document id, so it is that and
 * visibly nothing more.
 */
const ACTIVE_TOKEN = 'TEST-ACTIVE-TABLE-TOKEN-01';
const REVOKED_TOKEN = 'TEST-REVOKED-TABLE-TOKEN-1';

/** The audit entry the owned table's state was reached by (issue #1092). */
const STORED_TRANSITION = 'stored-transition';
const STORED_VISIT = 'stored-visit';

/**
 * The two guests at the owned table, and the names their sessions are stored
 * under (issue #1101).
 *
 * The names are derived by `tableSessionId`, which this project's specs cannot
 * import - the model library is outside the `rootDir` - so they are spelled out
 * here and `table-session-parity.spec.ts` is what keeps the derivation itself
 * honest. `CONSUMER` is one of them, because the guest who reads their own
 * session is an ordinary account with no role at all.
 */
const OTHER_GUEST = 'other-guest-uid';
const CONSUMER_SESSION = `${OWNED_TABLE.length}_${OWNED_TABLE}_${CONSUMER}`;
const CONSUMER_ORDER = 'consumer-order';
const OTHER_GUEST_ORDER = 'other-guest-order';
const OTHER_GUEST_SESSION = `${OWNED_TABLE.length}_${OWNED_TABLE}_${OTHER_GUEST}`;

/**
 * The signal the consumer raised from that table (GitHub issue #1106).
 *
 * Named `{length}_{tableId}_{kind}`, so the phone that raised it derives the
 * name and subscribes to the answer - the same trick the session name plays,
 * pointed at a table instead of at a guest.
 */
const CONSUMER_CALL = `${OWNED_TABLE.length}_${OWNED_TABLE}_callStaff`;

/** One raised by somebody else at a table this consumer is not at. */
const OTHER_CALL = `${TOKENED_TABLE.length}_${TOKENED_TABLE}_requestBill`;

/**
 * A row saying that table's code is being worked on (GitHub issue #1107).
 *
 * Named `{length}_{tableId}_{kind}` like the signal above, and readable by an
 * entirely different set of people: an anomaly is something said *about* a
 * guest's scan rather than something a guest asked for, so no guest clause
 * admits anybody to it.
 */
const RATE_LIMITED_ANOMALY = `${OWNED_TABLE.length}_${OWNED_TABLE}_rateLimited`;

/** The version the owned room is stored at, so a stale save has one to miss. */
const STORED_ROOM_VERSION = 3;

/** The floor-plan room the owned restaurant is stored with. */
interface RoomFixture {
  name: string;
  order: number;
  size: { width: number; height: number };
  objects: {
    id: string;
    type: string;
    position: { x: number; y: number };
    size: { width: number; height: number };
    rotation: number;
  }[];
  version: number;
}

const roomAtVersion = (version: number): RoomFixture => ({
  name: 'Main dining room',
  order: 0,
  size: { width: 8000, height: 6000 },
  objects: [
    {
      id: 'wall-1',
      type: 'wall',
      position: { x: 4000, y: 0 },
      size: { width: 8000, height: 120 },
      rotation: 0,
    },
  ],
  version,
});

const STORED_DRAFT_REVISION = 2;

interface DraftFixture {
  name: string;
  size: { width: number; height: number };
  objects: unknown[];
  tables: unknown[];
  revision: number;
  updatedAt: number;
}

const draftAtRevision = (revision: number): DraftFixture => ({
  name: 'Main dining room',
  size: { width: 8000, height: 6000 },
  objects: [],
  tables: [],
  revision,
  updatedAt: 1789030800000,
});

const TABLE_FIXTURE = {
  label: '12',
  roomId: OWNED_ROOM,
  position: { x: 2000, y: 3000 },
  rotation: 0,
  seats: 4,
  enabled: true,
  shape: 'round',
  diameter: 900,
};

let testEnv: RulesTestEnvironment;

const asOperator = (): Firestore =>
  testEnv.authenticatedContext(OPERATOR, { roles: ['admin'] }).firestore();

const asOwner = (): Firestore =>
  testEnv.authenticatedContext(OWNER, { roles: ['business'] }).firestore();

const asOtherBusiness = (): Firestore =>
  testEnv
    .authenticatedContext(OTHER_BUSINESS, { roles: ['business'] })
    .firestore();

const asConsumer = (): Firestore =>
  testEnv.authenticatedContext(CONSUMER).firestore();

const asStranger = (): Firestore =>
  testEnv.authenticatedContext(STRANGER).firestore();

/** The consumer account, made a creator (GitHub issue #2328). */
const asCreator = (): Firestore =>
  testEnv.authenticatedContext(CONSUMER, { roles: ['creator'] }).firestore();

const CO_OWNER = 'co-owner-uid';

const asCoOwner = (): Firestore =>
  testEnv.authenticatedContext(CO_OWNER, { roles: ['business'] }).firestore();

const asStaff = (): Firestore =>
  testEnv.authenticatedContext(STRANGER, { roles: ['staff'] }).firestore();

/**
 * A caller with no session at all.
 *
 * It was called `anonymously` until issue #1565, which is the word Firebase
 * uses for the opposite thing - a session that carries a uid. Every deny it
 * proved was a deny against a signed-*out* caller, so for as long as the name
 * stood, the rules had no test for a table guest at all and looked as though
 * they had one everywhere. See {@link asTableGuest}.
 */
const signedOut = (): Firestore => testEnv.unauthenticatedContext().firestore();

/**
 * An anonymous table guest: the session `signInAsGuest` mints for a phone that
 * scanned a QR code (issue #1101), and the principal issue #1565 bounds.
 *
 * It carries `CONSUMER`'s uid on purpose, so the fixtures written for the guest
 * at `OWNED_TABLE` - their session, their order, the assistance request they
 * raised - are reached by a caller of the right *kind* as well as the right
 * name. The only difference from {@link asConsumer} is the sign-in provider,
 * which is what `isMember()` reads, so a pair of assertions across the two
 * contexts says exactly what the guest's anonymity costs them.
 */
const asTableGuest = (): Firestore =>
  testEnv
    .authenticatedContext(CONSUMER, {
      firebase: { sign_in_provider: 'anonymous' },
    })
    .firestore();

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(
        resolve(__dirname, '../../../../firestore.rules'),
        'utf8',
      ),
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

/**
 * The fixtures every block reads from, written with rules disabled because they
 * are the *state* the rules are evaluated against, not writes under test.
 */
beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, 'restaurants', OWNED_RESTAURANT), {
      name: 'Owned Bistro',
      ownerUserIds: [OWNER],
      claimStatus: 'claimed',
      menuId: OWNED_MENU,
    });
    await setDoc(doc(db, 'restaurants', FOREIGN_RESTAURANT), {
      name: 'Someone Else',
      ownerUserIds: [OTHER_BUSINESS],
      claimStatus: 'claimed',
      menuId: FOREIGN_MENU,
    });
    await setDoc(doc(db, 'restaurants', 'unowned-restaurant'), {
      name: 'Nobody Holds This',
    });

    await setDoc(doc(db, 'menus', OWNED_MENU), {
      restaurantId: OWNED_RESTAURANT,
      categories: [],
    });
    await setDoc(doc(db, 'menus', FOREIGN_MENU), {
      restaurantId: FOREIGN_RESTAURANT,
      categories: [],
    });
    // A menu written before this rule existed: no `restaurantId` at all.
    await setDoc(doc(db, 'menus', LEGACY_MENU), { categories: [] });

    await setDoc(doc(db, 'bites', 'consumer-bite'), {
      userId: CONSUMER,
      name: 'Ramen',
      thumbup: 3,
    });
    await setDoc(doc(db, 'bites', 'consumer-bite', 'likes', STRANGER), {
      userId: STRANGER,
      likeType: 'thumbup',
      biteId: 'consumer-bite',
    });

    await setDoc(doc(db, 'reviews', 'consumer-review'), {
      authorId: CONSUMER,
      biteId: 'consumer-bite',
      review: 'Good',
    });
    await setDoc(doc(db, 'bucketlists', 'consumer-list'), {
      userId: CONSUMER,
      name: 'Munich',
      biteIds: [],
    });
    await setDoc(doc(db, 'bucketlists', 'stranger-list'), {
      userId: STRANGER,
      name: 'Lisbon',
      biteIds: [],
    });
    await setDoc(doc(db, 'trips', 'consumer-trip'), {
      userId: CONSUMER,
      title: 'Southeast Asia',
      startDate: '2026-12-01',
      endDate: '2027-01-15',
    });
    await setDoc(doc(db, 'biteTrails', 'consumer-trail'), {
      ownerId: CONSUMER,
      name: 'Munich Trail',
      biteIds: [],
    });

    await setDoc(doc(db, 'users', CONSUMER), {
      userId: CONSUMER,
      displayName: 'Consumer',
      email: 'consumer@test.com',
      photoUrl: '',
      about: 'Hungry',
      biteCount: 7,
      subscriptionTier: 0,
      followersCount: 2,
    });
    await setDoc(doc(db, 'users', STRANGER), {
      userId: STRANGER,
      displayName: 'Stranger',
      email: 'stranger@test.com',
      photoUrl: '',
    });
    await setDoc(doc(db, 'settings', CONSUMER), { theme: 'dark' });

    // Written only by `addRestaurantStaff` through the Admin SDK (issue #1537).
    await setDoc(doc(db, 'restaurantStaff', STRANGER), {
      userId: STRANGER,
      restaurantId: OWNED_RESTAURANT,
      addedBy: OWNER,
      addedAt: '2026-09-10T09:00:00.000Z',
      addedAtTimestamp: 1789030800000,
    });

    // The floor plan of the owned restaurant, plus one belonging to another
    // account, so a cross-account read has something real to be refused (#1081).
    await setDoc(
      doc(db, 'restaurants', OWNED_RESTAURANT, 'rooms', OWNED_ROOM),
      roomAtVersion(STORED_ROOM_VERSION),
    );
    await setDoc(
      doc(db, 'restaurants', OWNED_RESTAURANT, 'tables', OWNED_TABLE),
      TABLE_FIXTURE,
    );
    await setDoc(
      doc(db, 'restaurants', OWNED_RESTAURANT, 'tables', TOKENED_TABLE),
      { ...TABLE_FIXTURE, label: '14', qrTokenId: ACTIVE_TOKEN },
    );
    await setDoc(
      doc(db, 'restaurants', FOREIGN_RESTAURANT, 'rooms', FOREIGN_ROOM),
      roomAtVersion(1),
    );

    // The owner's unpublished arrangement, in its own subcollection so that a
    // staff read of the published room cannot reach it (issue #1088).
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'rooms',
        OWNED_ROOM,
        'drafts',
        'current',
      ),
      draftAtRevision(STORED_DRAFT_REVISION),
    );

    // Written only by `transitionTableState` through the Admin SDK, which is
    // what makes two staff seating one table resolve to one outcome (#1092).
    await setDoc(
      doc(db, 'restaurants', OWNED_RESTAURANT, 'tableStates', OWNED_TABLE),
      {
        tableId: OWNED_TABLE,
        restaurantId: OWNED_RESTAURANT,
        status: 'occupied',
        since: 1789030800000,
        updatedByUserId: STRANGER,
      },
    );
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'tableStateTransitions',
        STORED_TRANSITION,
      ),
      {
        tableId: OWNED_TABLE,
        restaurantId: OWNED_RESTAURANT,
        from: 'available',
        to: 'occupied',
        actorUserId: STRANGER,
        actorRoles: ['staff'],
        at: 1789030800000,
        atIso: '2026-09-10T09:00:00.000Z',
      },
    );

    // The party at that table, written only by `transitionTableState` and
    // `moveTableVisit` through the Admin SDK (issue #1095). Under the
    // restaurant rather than under the table, so deleting the table from the
    // plan does not take the record of what happened at it.
    await setDoc(
      doc(db, 'restaurants', OWNED_RESTAURANT, 'visits', STORED_VISIT),
      {
        id: STORED_VISIT,
        restaurantId: OWNED_RESTAURANT,
        tableId: OWNED_TABLE,
        status: 'open',
        openedAt: 1789030800000,
        guestCount: 4,
        openedByUserId: STRANGER,
      },
    );

    // Two guests at that table, written only by `startTableSession`,
    // `leaveTableSession` and `transitionTableState` through the Admin SDK
    // (issue #1101). Named `{length}_{tableId}_{uid}`, so the phone that
    // started a session can derive the name and read its own back.
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'tableSessions',
        CONSUMER_SESSION,
      ),
      {
        id: CONSUMER_SESSION,
        restaurantId: OWNED_RESTAURANT,
        tableId: OWNED_TABLE,
        guestUserId: CONSUMER,
        status: 'active',
        visitId: STORED_VISIT,
        startedAt: 1789030800000,
        lastActiveAt: 1789030800000,
        isAnonymousGuest: true,
      },
    );
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'tableSessions',
        OTHER_GUEST_SESSION,
      ),
      {
        id: OTHER_GUEST_SESSION,
        restaurantId: OWNED_RESTAURANT,
        tableId: OWNED_TABLE,
        guestUserId: OTHER_GUEST,
        status: 'active',
        visitId: STORED_VISIT,
        startedAt: 1789030800000,
        lastActiveAt: 1789030800000,
        isAnonymousGuest: true,
      },
    );

    // What those two guests sent to the kitchen, written only by
    // `submitTableOrder` through the Admin SDK (issue #1103). Under the visit
    // and not the table, so a party walked to another table keeps them.
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'visits',
        STORED_VISIT,
        'orders',
        CONSUMER_ORDER,
      ),
      {
        id: CONSUMER_ORDER,
        restaurantId: OWNED_RESTAURANT,
        visitId: STORED_VISIT,
        tableId: OWNED_TABLE,
        sessionId: CONSUMER_SESSION,
        guestUserId: CONSUMER,
        status: 'submitted',
        lines: [
          {
            menuItemId: 'item-margherita',
            name: 'Margherita',
            price: 12,
            currency: 'EUR',
            quantity: 1,
          },
        ],
        currency: 'EUR',
        total: 12,
        submittedAt: 1789030900000,
        statusChangedAt: 1789030900000,
      },
    );
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'visits',
        STORED_VISIT,
        'orders',
        OTHER_GUEST_ORDER,
      ),
      {
        id: OTHER_GUEST_ORDER,
        restaurantId: OWNED_RESTAURANT,
        visitId: STORED_VISIT,
        tableId: OWNED_TABLE,
        sessionId: OTHER_GUEST_SESSION,
        guestUserId: OTHER_GUEST,
        status: 'submitted',
        lines: [
          {
            menuItemId: 'item-tiramisu',
            name: 'Tiramisu',
            price: 6,
            currency: 'EUR',
            quantity: 2,
          },
        ],
        currency: 'EUR',
        total: 12,
        submittedAt: 1789030900000,
        statusChangedAt: 1789030900000,
      },
    );

    // The two things a guest asks a waiter for, written only by
    // `requestTableAssistance` and `acknowledgeTableAssistance` through the
    // Admin SDK (issue #1106). Named after the table and the kind, which is
    // what makes a repeated tap join a signal rather than raise a second one.
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'assistanceRequests',
        CONSUMER_CALL,
      ),
      {
        id: CONSUMER_CALL,
        restaurantId: OWNED_RESTAURANT,
        tableId: OWNED_TABLE,
        visitId: STORED_VISIT,
        kind: 'callStaff',
        status: 'open',
        requestedAt: 1789030900000,
        lastRequestedAt: 1789030900000,
        requestedByUserIds: [CONSUMER],
      },
    );
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'assistanceRequests',
        OTHER_CALL,
      ),
      {
        id: OTHER_CALL,
        restaurantId: OWNED_RESTAURANT,
        tableId: TOKENED_TABLE,
        kind: 'requestBill',
        status: 'open',
        requestedAt: 1789030900000,
        lastRequestedAt: 1789030900000,
        requestedByUserIds: [OTHER_GUEST],
      },
    );

    // What the restaurant is told about scans that do not look ordinary,
    // written only by `recordScanAnomaly` and `dismissScanAnomaly` through the
    // Admin SDK (issue #1107).
    await setDoc(
      doc(
        db,
        'restaurants',
        OWNED_RESTAURANT,
        'scanAnomalies',
        RATE_LIMITED_ANOMALY,
      ),
      {
        id: RATE_LIMITED_ANOMALY,
        restaurantId: OWNED_RESTAURANT,
        tableId: OWNED_TABLE,
        tableLabel: '12',
        kind: 'rateLimited',
        status: 'open',
        firstSeenAt: 1789030900000,
        lastSeenAt: 1789030900000,
        count: 3,
      },
    );

    // The durable scan counters, which no client reads and no client writes
    // (issue #1107). Seeded so the refusals below are refusals about a document
    // that exists rather than about one that does not.
    await setDoc(doc(db, 'scanRateLimits', 'token_ABCDEFGH_1789030860000'), {
      dimension: 'token',
      windowStartedAt: 1789030860000,
      count: 12,
    });

    // Written only by `issueTableQrTokens`, `rotateTableQrToken` and
    // `syncTableQrTokenOnTableWrite` through the Admin SDK (issue #1086).
    await setDoc(doc(db, 'tableTokens', ACTIVE_TOKEN), {
      restaurantId: OWNED_RESTAURANT,
      roomId: OWNED_ROOM,
      tableId: TOKENED_TABLE,
      tableLabel: '14',
      tableEnabled: true,
      status: 'active',
      issuedAt: '2026-09-10T09:00:00.000Z',
      issuedAtTimestamp: 1789030800000,
    });
    await setDoc(doc(db, 'tableTokens', REVOKED_TOKEN), {
      restaurantId: OWNED_RESTAURANT,
      roomId: OWNED_ROOM,
      tableId: 'a-table-that-was-deleted',
      tableLabel: '21',
      tableEnabled: false,
      status: 'revoked',
      issuedAt: '2026-08-01T09:00:00.000Z',
      issuedAtTimestamp: 1785574800000,
      endedAt: '2026-09-01T09:00:00.000Z',
      endedAtTimestamp: 1788253200000,
    });

    await setDoc(doc(db, 'meta', 'leaderboard'), { entries: [] });
    await setDoc(doc(db, 'meta', 'postingStreakStats'), {
      usersWithStreakOfTwoOrMore: 3,
      streaksBroken: 1,
    });
    await setDoc(doc(db, 'displayNames', 'consumer'), { userId: CONSUMER });
    await setDoc(doc(db, 'restaurantCandidates', 'candidate-1'), {
      status: 'pending',
    });
    await setDoc(doc(db, 'dietaryLabelTallies', 'bite__consumer-bite'), {
      scopeKey: 'bite__consumer-bite',
      biteId: 'consumer-bite',
      items: { 'consumer-bite': { vegan: { dispute: 1 } } },
    });
    await setDoc(
      doc(db, 'dietaryLabelVotes', `bite__consumer-bite__${STRANGER}`),
      {
        uid: STRANGER,
        scopeKey: 'bite__consumer-bite',
        items: { 'consumer-bite': { vegan: { vote: 'dispute' } } },
      },
    );
    await setDoc(doc(db, 'biteReports', `consumer-bite_${STRANGER}`), {
      biteId: 'consumer-bite',
      reporterUid: STRANGER,
      reason: 'spam',
      status: 'open',
    });
    await setDoc(doc(db, 'userReports', `${CONSUMER}_${STRANGER}`), {
      reportedUid: CONSUMER,
      reporterUid: STRANGER,
      reason: 'harassment',
      status: 'open',
    });
    await setDoc(doc(db, 'reviewReports', `review-1_${STRANGER}`), {
      reviewId: 'review-1',
      biteId: 'consumer-bite',
      threadId: 'review-1',
      reviewAuthorId: CONSUMER,
      reporterUid: STRANGER,
      reason: 'harassment',
      status: 'open',
    });
    await setDoc(doc(db, 'hiddenReviews', 'review-1'), {
      reviewId: 'review-1',
      review: 'Hidden text.',
      author: 'Consumer',
      authorId: CONSUMER,
      biteId: '/bites/consumer-bite',
      threadId: 'review-1',
      hiddenBy: OPERATOR,
      reason: 'harassment',
    });
    await setDoc(doc(db, 'accountDeletions', 'deletion-1'), {
      userId: 'gone-uid',
    });
    await setDoc(doc(db, 'pushTokens', 'token-1'), {
      userUid: CONSUMER,
      installationId: 'installation-1',
    });

    // The new-user follow-up mails (issues #1707, #1874, #1894), all Admin SDK
    // only.
    await setDoc(doc(db, 'config', 'newUserFollowUp'), {
      biteIds: ['bite-1'],
      userIds: [],
    });
    await setDoc(doc(db, 'newUserFollowUps', CONSUMER), { status: 'sent' });
    await setDoc(doc(db, 'newUserWeekFollowUps', CONSUMER), { status: 'sent' });
    await setDoc(doc(db, 'newUserMonthFollowUps', CONSUMER), {
      status: 'sent',
    });
    await setDoc(doc(db, 'emailOptOuts', 'opt-out-token-1'), {
      uid: CONSUMER,
    });

    // The AI dish explanations and the daily AI counters, written only by
    // `explainBite` and `generateBiteDescription` through the Admin SDK
    // (issues #2030, #2106).
    await setDoc(doc(db, 'biteExplanations', 'consumer-bite_tr'), {
      biteId: 'consumer-bite',
      language: 'tr',
      dishName: 'Mantı',
      status: 'ok',
    });
    await setDoc(doc(db, 'aiUsage', CONSUMER), {
      day: '2026-11-18',
      explanations: 3,
    });
    // A content-check verdict, written only by `checkContent` (issue #1610).
    await setDoc(doc(db, 'contentChecks', 'a'.repeat(64)), {
      category: 'none',
    });
  });
});

describe('restaurants', () => {
  it('lets the assigned owner edit the restaurant profile', async () => {
    await assertSucceeds(
      updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
        description: 'Family-run since 1998',
      }),
    );
  });

  it('refuses a business account editing a restaurant it does not hold', async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'restaurants', OWNED_RESTAURANT), {
        description: 'Not mine to write',
      }),
    );
  });

  it('refuses an unheld restaurant to every business account', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', 'unowned-restaurant'), {
        description: 'Unclaimed',
      }),
    );
  });

  /**
   * The forgery this issue was reopened for: before these rules, one PATCH
   * writing `ownerUserId` made any business account the owner of any
   * restaurant, leaving nothing in the operator log because no operator was
   * involved.
   */
  it('refuses a business account assigning itself a restaurant', async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'restaurants', 'unowned-restaurant'), {
        ownerUserId: OTHER_BUSINESS,
        claimStatus: 'claimed',
      }),
    );
  });

  it('refuses the owner rewriting the ownership fields of its own restaurant', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
        ownerUserId: OTHER_BUSINESS,
      }),
    );
  });

  it('refuses an operator writing the ownership fields from a client', async () => {
    await assertFails(
      updateDoc(doc(asOperator(), 'restaurants', 'unowned-restaurant'), {
        ownerUserId: OWNER,
        claimStatus: 'claimed',
      }),
    );
  });

  it('lets an operator create a restaurant', async () => {
    await assertSucceeds(
      setDoc(doc(asOperator(), 'restaurants', 'operator-created'), {
        name: 'Verified Place',
        position: { latitude: 48.1, longitude: 11.5 },
      }),
    );
  });

  it('refuses an operator creating a restaurant that is already owned', async () => {
    await assertFails(
      setDoc(doc(asOperator(), 'restaurants', 'operator-created'), {
        name: 'Verified Place',
        ownerUserId: OWNER,
      }),
    );
  });

  it('refuses a business account creating a restaurant for itself', async () => {
    await assertFails(
      setDoc(doc(asOwner(), 'restaurants', 'self-created'), {
        name: 'My Own Place',
      }),
    );
  });

  it('still lets any signed-in account read restaurants', async () => {
    await assertSucceeds(
      getDoc(doc(asConsumer(), 'restaurants', OWNED_RESTAURANT)),
    );
  });

  /**
   * Only the restaurant states it (issue #1830). No rule names the field: the
   * restaurant rule already gives every non-ownership field to the holder and
   * to an operator, and these pin that it covers this one, both ways it is
   * written - a value through the field path, and "Not stated" as a delete.
   */
  describe('the published photo (issue #2141)', () => {
    it('lets the owner mark a photo upload pending or failed', async () => {
      for (const imageStatus of ['pending', 'failed']) {
        await assertSucceeds(
          updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
            imageStatus,
            imageUploadStartedAtTimestamp: Date.now(),
          }),
        );
      }
    });

    it('refuses the owner publishing a photo itself', async () => {
      for (const fields of [
        { imagePath: 'https://example.com/photo.jpg' },
        { imagePath: '' },
        { imageStatus: 'uploaded' },
        { imageStatus: 'refused' },
        { imageRefusalCategory: 'violence' },
        { image: 'data:image/jpeg;base64,AAAA' },
        // The wait on a check that could not run (issue #2142).
        { imageCheckPath: 'images/restaurants/other/photo.jpg' },
        { imageCheckNextAt: 0 },
        { imageCheckAttempts: 7 },
      ]) {
        await assertFails(
          updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), fields),
        );
      }
    });

    it('lets an operator write the photo from the admin app', async () => {
      await assertSucceeds(
        updateDoc(doc(asOperator(), 'restaurants', OWNED_RESTAURANT), {
          imagePath: 'https://example.com/photo.jpg',
          imageStatus: 'uploaded',
        }),
      );
    });
  });

  describe('the gender-neutral restroom (issue #1830)', () => {
    it.each([true, false])('lets the owner state %s', async (value) => {
      await assertSucceeds(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          'facilities.genderNeutralRestroom': value,
        }),
      );
    });

    it('lets the owner take the answer back by removing the field', async () => {
      await updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
        'facilities.genderNeutralRestroom': true,
      });

      await assertSucceeds(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          'facilities.genderNeutralRestroom': deleteField(),
        }),
      );
    });

    it('refuses a business account that does not hold the restaurant', async () => {
      await assertFails(
        updateDoc(doc(asOtherBusiness(), 'restaurants', OWNED_RESTAURANT), {
          'facilities.genderNeutralRestroom': false,
        }),
      );
    });

    it('refuses a consumer stating it for the restaurant', async () => {
      await assertFails(
        updateDoc(doc(asConsumer(), 'restaurants', OWNED_RESTAURANT), {
          'facilities.genderNeutralRestroom': false,
        }),
      );
    });

    it('refuses a staff account stating it for the restaurant', async () => {
      await assertFails(
        updateDoc(doc(asStaff(), 'restaurants', OWNED_RESTAURANT), {
          'facilities.genderNeutralRestroom': true,
        }),
      );
    });
  });

  /**
   * The dietary statements and the cross-contamination note (issue #2194)
   * are written by `saveRestaurantDietaryStatements` alone, so the note is
   * checked first. Every client write is refused, the holder's included.
   */
  describe('the dietary statements (issue #2194)', () => {
    it.each([
      ['the owner', (): Firestore => asOwner()],
      ['an operator', (): Firestore => asOperator()],
      [
        'a business account that does not hold it',
        (): Firestore => asOtherBusiness(),
      ],
      ['a consumer', (): Firestore => asConsumer()],
    ])('refuses %s writing them from a client', async (_who, as) => {
      for (const fields of [
        { dietaryStatements: ['fully-halal'] },
        { crossContaminationNote: 'Unchecked text' },
      ]) {
        await assertFails(
          updateDoc(doc(as(), 'restaurants', OWNED_RESTAURANT), fields),
        );
      }
    });

    it('refuses an operator creating a restaurant that carries them', async () => {
      await assertFails(
        setDoc(doc(asOperator(), 'restaurants', 'new-dietary-restaurant'), {
          name: 'New',
          dietaryStatements: ['fully-kosher'],
        }),
      );
    });

    it('leaves the owner editing the rest of the restaurant', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await updateDoc(
          doc(context.firestore(), 'restaurants', OWNED_RESTAURANT),
          { dietaryStatements: ['fully-halal'] },
        );
      });

      await assertSucceeds(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          description: 'Still mine to write',
        }),
      );
    });
  });

  /**
   * A mobile vendor (issue #2341): the holder marks it mobile and says where it
   * is now, and nobody else does. `currentGeohash` is the backend's.
   */
  describe('the mobile vendor (issue #2341)', () => {
    const HOUR = 60 * 60 * 1000;
    const position = (
      fields: Record<string, unknown> = {},
    ): Record<string, unknown> => {
      const setAtTimestamp = Date.now();

      return {
        latitude: 48.135,
        longitude: 11.576,
        mode: 'manual',
        setAtTimestamp,
        staleAtTimestamp: setAtTimestamp + 8 * HOUR,
        ...fields,
      };
    };

    it('lets the owner mark the restaurant mobile and a food truck', async () => {
      await assertSucceeds(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          mobile: true,
          categories: ['food-truck'],
        }),
      );
    });

    it('refuses a mobile flag that is not a boolean', async () => {
      await assertFails(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          mobile: 'yes',
        }),
      );
    });

    it('lets the owner write the current position of a mobile restaurant', async () => {
      for (const mode of ['manual', 'tracked']) {
        await assertSucceeds(
          updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
            mobile: true,
            currentPosition: position({ mode }),
          }),
        );
      }
    });

    it('lets the owner remove the current position and the flag', async () => {
      await updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
        mobile: true,
        currentPosition: position(),
      });

      await assertSucceeds(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          mobile: deleteField(),
          currentPosition: deleteField(),
        }),
      );
    });

    it('refuses a current position on a restaurant that is not mobile', async () => {
      await assertFails(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          currentPosition: position(),
        }),
      );
    });

    it('refuses a current position that goes stale more than 24 hours after it was set', async () => {
      const setAtTimestamp = Date.now();

      await assertFails(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          mobile: true,
          currentPosition: position({
            setAtTimestamp,
            staleAtTimestamp: setAtTimestamp + 24 * HOUR + 1,
          }),
        }),
      );
    });

    it('refuses a current position set in the future to outlive the day', async () => {
      const setAtTimestamp = Date.now() + 30 * 24 * HOUR;

      await assertFails(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          mobile: true,
          currentPosition: position({
            setAtTimestamp,
            staleAtTimestamp: setAtTimestamp + HOUR,
          }),
        }),
      );
    });

    it('refuses a malformed current position', async () => {
      for (const fields of [
        { staleAtTimestamp: Date.now() - HOUR },
        { latitude: 91 },
        { longitude: '11.5' },
        { mode: 'guessed' },
        { extra: true },
      ]) {
        await assertFails(
          updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
            mobile: true,
            currentPosition: position(fields),
          }),
        );
      }
    });

    it.each([
      ['an operator', (): Firestore => asOperator()],
      [
        'a business account that does not hold it',
        (): Firestore => asOtherBusiness(),
      ],
      ['a consumer', (): Firestore => asConsumer()],
      ['a staff account', (): Firestore => asStaff()],
    ])('refuses %s writing either', async (_who, as) => {
      for (const fields of [
        { mobile: true },
        { currentPosition: position() },
      ]) {
        await assertFails(
          updateDoc(doc(as(), 'restaurants', OWNED_RESTAURANT), fields),
        );
      }
    });

    it('leaves an operator editing the rest of a mobile restaurant', async () => {
      await updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
        mobile: true,
        currentPosition: position(),
      });

      await assertSucceeds(
        updateDoc(doc(asOperator(), 'restaurants', OWNED_RESTAURANT), {
          description: 'Corrected by an operator',
        }),
      );
    });

    it('refuses an operator creating a restaurant that is already mobile', async () => {
      await assertFails(
        setDoc(doc(asOperator(), 'restaurants', 'new-mobile-restaurant'), {
          name: 'New',
          mobile: true,
        }),
      );
    });

    it.each([
      ['the owner', (): Firestore => asOwner()],
      ['an operator', (): Firestore => asOperator()],
    ])('refuses %s writing the current geohash', async (_who, as) => {
      await assertFails(
        updateDoc(doc(as(), 'restaurants', OWNED_RESTAURANT), {
          currentGeohash: 'u281z',
        }),
      );
    });

    it.each([
      ['the owner', (): Firestore => asOwner()],
      ['an operator', (): Firestore => asOperator()],
    ])(
      'refuses %s reading or writing the dismissed Bite links (issue #2346)',
      async (_who, as) => {
        const dismissed = doc(
          as(),
          'restaurants',
          OWNED_RESTAURANT,
          'dismissedBiteLinks',
          'bite-1',
        );

        await assertFails(getDoc(dismissed));
        await assertFails(setDoc(dismissed, { biteId: 'bite-1' }));
      },
    );
  });
});

/**
 * Following a restaurant (GitHub issue #2132). The follow is kept under the
 * guest and read by the guest alone; the count on the restaurant is the
 * backend's.
 */
describe('restaurant follows', () => {
  const follow = (
    as: Firestore,
    uid: string,
    restaurantId: string,
  ): ReturnType<typeof doc> =>
    doc(as, 'users', uid, 'followedRestaurants', restaurantId);

  const FOLLOW = {
    restaurantId: OWNED_RESTAURANT,
    createdAt: '2026-11-24T12:00:00.000Z',
    createdAtTimestamp: 1795000000000,
  };

  it('lets a guest follow a restaurant, read the follow and unfollow it', async () => {
    const ref = follow(asConsumer(), CONSUMER, OWNED_RESTAURANT);

    await assertSucceeds(setDoc(ref, FOLLOW));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(deleteDoc(ref));
  });

  it('refuses following a place that is not a restaurant', async () => {
    await assertFails(
      setDoc(follow(asConsumer(), CONSUMER, 'unverified-place'), {
        ...FOLLOW,
        restaurantId: 'unverified-place',
      }),
    );
  });

  it('refuses a follow written for somebody else', async () => {
    await assertFails(
      setDoc(follow(asStranger(), CONSUMER, OWNED_RESTAURANT), FOLLOW),
    );
  });

  it('refuses a follow naming another restaurant, or carrying more', async () => {
    await assertFails(
      setDoc(follow(asConsumer(), CONSUMER, OWNED_RESTAURANT), {
        ...FOLLOW,
        restaurantId: FOREIGN_RESTAURANT,
      }),
    );
    await assertFails(
      setDoc(follow(asConsumer(), CONSUMER, OWNED_RESTAURANT), {
        ...FOLLOW,
        note: 'extra',
      }),
    );
  });

  it('refuses an anonymous table guest', async () => {
    await assertFails(
      setDoc(follow(asTableGuest(), CONSUMER, OWNED_RESTAURANT), FOLLOW),
    );
  });

  it("keeps a guest's follows from the restaurant's owner", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        follow(context.firestore(), CONSUMER, OWNED_RESTAURANT),
        FOLLOW,
      );
    });

    await assertFails(getDoc(follow(asOwner(), CONSUMER, OWNED_RESTAURANT)));
    await assertFails(
      getDocs(collection(asOwner(), 'users', CONSUMER, 'followedRestaurants')),
    );
  });

  it.each([
    ['the owner', (): Firestore => asOwner()],
    ['an operator', (): Firestore => asOperator()],
    ['a consumer', (): Firestore => asConsumer()],
  ])('refuses %s writing the follower count', async (_who, as) => {
    await assertFails(
      updateDoc(doc(as(), 'restaurants', OWNED_RESTAURANT), {
        followersCount: 99,
      }),
    );
  });

  it.each([
    ['the owner', (): Firestore => asOwner()],
    ['an operator', (): Firestore => asOperator()],
  ])(
    'refuses %s writing the dietary strikes (issue #2198)',
    async (_who, as) => {
      await assertFails(
        updateDoc(doc(as(), 'restaurants', OWNED_RESTAURANT), {
          dietaryStrikes: [],
        }),
      );
    },
  );

  it('refuses an operator creating a restaurant that carries a follower count', async () => {
    await assertFails(
      setDoc(doc(asOperator(), 'restaurants', 'counted-restaurant'), {
        name: 'New',
        followersCount: 5,
      }),
    );
  });
});

/**
 * Ownership as a set (epic #1614, issue #1750).
 *
 * A restaurant held only through `ownerUserIds` - the shape the migration of
 * issue #1752 leaves behind - gives every member the rights the single owner
 * has, and nobody else any. The set is an ownership field like `claimStatus`:
 * only the operator callables write it, through the Admin SDK.
 */
describe('restaurants held through the owner set (epic #1614)', () => {
  const SET_RESTAURANT = 'set-held-restaurant';
  const SET_MENU = 'set-held-menu';

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();

      await setDoc(doc(db, 'restaurants', SET_RESTAURANT), {
        name: 'Two Owners',
        ownerUserIds: [OWNER, CO_OWNER],
        claimStatus: 'claimed',
        menuId: SET_MENU,
      });
      await setDoc(doc(db, 'menus', SET_MENU), {
        restaurantId: SET_RESTAURANT,
        categories: [],
      });
    });
  });

  it.each([
    ['the first owner', asOwner],
    ['the second owner', asCoOwner],
  ])('lets %s edit the restaurant', async (_, as) => {
    await assertSucceeds(
      updateDoc(doc(as(), 'restaurants', SET_RESTAURANT), {
        description: 'Run by two people',
      }),
    );
  });

  it('refuses a business account in neither field', async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'restaurants', SET_RESTAURANT), {
        description: 'Not mine to write',
      }),
    );
  });

  it.each([
    ['the first owner', asOwner],
    ['the second owner', asCoOwner],
  ])('lets %s save the menu', async (_, as) => {
    await assertSucceeds(
      updateDoc(doc(as(), 'menus', SET_MENU), {
        restaurantId: SET_RESTAURANT,
        categories: [{ title: 'Starters', items: [] }],
      }),
    );
  });

  it('refuses the menu to a business account in neither field', async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'menus', SET_MENU), {
        restaurantId: SET_RESTAURANT,
        categories: [{ title: 'Injected', items: [] }],
      }),
    );
  });

  it.each([
    ['the first owner', asOwner],
    ['the second owner', asCoOwner],
  ])('lets %s save the floor plan', async (_, as) => {
    await assertSucceeds(
      setDoc(
        doc(as(), 'restaurants', SET_RESTAURANT, 'rooms', 'terrace'),
        roomAtVersion(1),
      ),
    );
  });

  it('refuses the floor plan to a business account in neither field', async () => {
    await assertFails(
      setDoc(
        doc(
          asOtherBusiness(),
          'restaurants',
          SET_RESTAURANT,
          'rooms',
          'terrace',
        ),
        roomAtVersion(1),
      ),
    );
  });

  it('refuses a business account adding itself to an unheld restaurant', async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'restaurants', 'unowned-restaurant'), {
        ownerUserIds: [OTHER_BUSINESS],
        claimStatus: 'claimed',
      }),
    );
  });

  it('refuses a business account adding itself to a held restaurant', async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'restaurants', SET_RESTAURANT), {
        ownerUserIds: arrayUnion(OTHER_BUSINESS),
      }),
    );
  });

  it('refuses an owner adding another account to the set', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', SET_RESTAURANT), {
        ownerUserIds: arrayUnion(OTHER_BUSINESS),
      }),
    );
  });

  it('refuses an owner removing another owner from the set', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', SET_RESTAURANT), {
        ownerUserIds: arrayRemove(CO_OWNER),
      }),
    );
  });

  it('refuses an owner replacing the set', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', SET_RESTAURANT), {
        ownerUserIds: [OWNER],
      }),
    );
  });

  it('refuses an owner removing the set', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', SET_RESTAURANT), {
        ownerUserIds: deleteField(),
      }),
    );
  });

  it('refuses an owner adding another account to its restaurant', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
        ownerUserIds: [OWNER, OTHER_BUSINESS],
      }),
    );
  });

  /**
   * The single-owner field is gone (issue #1754). It stays a locked field, so
   * no client can write it back, and a leftover one on a document grants
   * nothing - or it would silently reopen access the migration closed.
   */
  describe('a leftover single-owner field (issue #1754)', () => {
    const LEFTOVER_RESTAURANT = 'leftover-restaurant';

    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
          doc(context.firestore(), 'restaurants', LEFTOVER_RESTAURANT),
          {
            name: 'Leftover',
            ownerUserId: OTHER_BUSINESS,
            claimStatus: 'claimed',
          },
        );
      });
    });

    it('grants the account it names nothing', async () => {
      await assertFails(
        updateDoc(doc(asOtherBusiness(), 'restaurants', LEFTOVER_RESTAURANT), {
          description: 'Not mine any more',
        }),
      );
    });

    it('refuses a client writing it, including the owner of the restaurant', async () => {
      await assertFails(
        updateDoc(doc(asOwner(), 'restaurants', OWNED_RESTAURANT), {
          ownerUserId: OWNER,
        }),
      );
    });
  });

  it('refuses an operator writing the set from a client', async () => {
    await assertFails(
      updateDoc(doc(asOperator(), 'restaurants', 'unowned-restaurant'), {
        ownerUserIds: [OWNER],
      }),
    );
  });

  it('refuses an operator creating a restaurant that carries the set', async () => {
    await assertFails(
      setDoc(doc(asOperator(), 'restaurants', 'operator-created'), {
        name: 'Verified Place',
        ownerUserIds: [OWNER],
      }),
    );
  });
});

describe('menus', () => {
  /**
   * The restaurant's labels live in `dietary`, refused to every client so a
   * label diners' disputes removed stays removed (issue #2198). Only the
   * `saveMenuDietaryLabels` callable and the backend write it.
   */
  describe('the dietary labels (issue #2198)', () => {
    it.each([
      ['the owner', (): Firestore => asOwner()],
      ['an operator', (): Firestore => asOperator()],
    ])('refuses %s writing them from a client', async (_who, as) => {
      await assertFails(
        updateDoc(doc(as(), 'menus', OWNED_MENU), {
          restaurantId: OWNED_RESTAURANT,
          dietary: { m1: { labels: ['vegan'] } },
        }),
      );
    });

    it('refuses the owner setting a removed label again by a direct write', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await updateDoc(doc(context.firestore(), 'menus', OWNED_MENU), {
          dietary: {
            m1: {
              removed: { vegan: { removedAt: '2026-11-27T00:00:00.000Z' } },
            },
          },
        });
      });

      await assertFails(
        updateDoc(doc(asOwner(), 'menus', OWNED_MENU), {
          restaurantId: OWNED_RESTAURANT,
          'dietary.m1.labels': ['vegan'],
        }),
      );
      await assertFails(
        updateDoc(doc(asOwner(), 'menus', OWNED_MENU), {
          restaurantId: OWNED_RESTAURANT,
          dietary: {},
        }),
      );
      // The rest of the menu stays the owner's to save.
      await assertSucceeds(
        updateDoc(doc(asOwner(), 'menus', OWNED_MENU), {
          restaurantId: OWNED_RESTAURANT,
          categories: [{ title: 'Mains', items: [] }],
        }),
      );
    });

    it('refuses a menu created with labels in it', async () => {
      await assertFails(
        setDoc(doc(asOwner(), 'menus', 'new-dietary-menu'), {
          restaurantId: OWNED_RESTAURANT,
          categories: [],
          dietary: { m1: { labels: ['vegan'] } },
        }),
      );
    });
  });

  it('lets the restaurant owner save its menu', async () => {
    await assertSucceeds(
      updateDoc(doc(asOwner(), 'menus', OWNED_MENU), {
        restaurantId: OWNED_RESTAURANT,
        categories: [{ title: 'Starters', items: [] }],
      }),
    );
  });

  /**
   * Proves the no-backfill claim: the rule reads the restaurant, never a field
   * on the menu, so a menu written before `restaurantId` existed is still
   * writable by the account holding its restaurant.
   */
  it('lets the owner save a menu that predates the restaurantId field', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(
        doc(context.firestore(), 'restaurants', OWNED_RESTAURANT),
        { menuId: LEGACY_MENU },
      );
    });

    await assertSucceeds(
      updateDoc(doc(asOwner(), 'menus', LEGACY_MENU), {
        restaurantId: OWNED_RESTAURANT,
        categories: [],
      }),
    );
  });

  it("refuses a business account saving another restaurant's menu", async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'menus', FOREIGN_MENU), {
        restaurantId: FOREIGN_RESTAURANT,
        categories: [{ title: 'Injected', items: [] }],
      }),
    );
  });

  /**
   * The claim has to be checked in both directions. Naming a restaurant the
   * caller really does own is not enough if that restaurant does not point at
   * this menu, or every owner could write every menu.
   */
  it('refuses naming an owned restaurant to reach a menu it does not point at', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'menus', FOREIGN_MENU), {
        restaurantId: OWNED_RESTAURANT,
        categories: [{ title: 'Injected', items: [] }],
      }),
    );
  });

  /**
   * The rule reads the document the write would leave behind, so a menu that
   * already carries the field is authorised without the write repeating it.
   * A menu that carries nothing has nothing to authorise from and is refused
   * until a write names its restaurant.
   */
  it('refuses a save on an unattributed menu that names no restaurant', async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'menus', LEGACY_MENU), {
        categories: [{ title: 'Anonymous', items: [] }],
      }),
    );
  });

  it('lets the restaurant owner create a menu for its restaurant', async () => {
    await assertSucceeds(
      addDoc(collection(asOwner(), 'menus'), {
        restaurantId: OWNED_RESTAURANT,
        categories: [],
      }),
    );
  });

  /**
   * A dish's dietary labels and options (issue #2194) live inside the menu,
   * so the menu's own owner check is what guards them.
   */
  it('lets the owner declare dietary labels on a dish and its variants', async () => {
    await assertSucceeds(
      updateDoc(doc(asOwner(), 'menus', OWNED_MENU), {
        restaurantId: OWNED_RESTAURANT,
        categories: [
          {
            title: 'Mains',
            items: [
              {
                id: 'pad-thai',
                name: 'Pad Thai',
                dietaryOptions: ['vegan'],
                variants: [
                  { id: 'tofu', name: 'Tofu', dietaryLabels: ['vegetarian'] },
                ],
              },
            ],
          },
        ],
      }),
    );
  });

  it("refuses a business account declaring labels on another restaurant's menu", async () => {
    await assertFails(
      updateDoc(doc(asOtherBusiness(), 'menus', OWNED_MENU), {
        restaurantId: OWNED_RESTAURANT,
        categories: [
          {
            title: 'Mains',
            items: [{ id: 'x', name: 'X', dietaryLabels: ['halal'] }],
          },
        ],
      }),
    );
  });

  it('refuses creating a menu for a restaurant the caller does not hold', async () => {
    await assertFails(
      addDoc(collection(asOwner(), 'menus'), {
        restaurantId: FOREIGN_RESTAURANT,
        categories: [],
      }),
    );
  });
});

describe('staff', () => {
  /**
   * What the role reaches, stated in one place (GitHub issue #1097).
   *
   * `staff` is a *narrowed* set rather than a smaller version of `business`,
   * and the narrowing is almost entirely made of refusals - so a suite that
   * only tested what the role can do would leave the permission set undefined
   * in exactly the direction that matters. What it may do at the data layer is
   * read: the published plan, the live state, the history and the visits of
   * the one restaurant it works at, each asserted in that collection's own
   * block. What it writes, it writes through `transitionTableState`, which
   * bypasses these rules entirely.
   *
   * Everything else is a deny case, and the ones below are the four the issue
   * names: the floor plan, the restaurant profile, the menu, and who works
   * here.
   */
  it('refuses a staff account writing a restaurant', async () => {
    await assertFails(
      updateDoc(doc(asStaff(), 'restaurants', OWNED_RESTAURANT), {
        description: 'Staff edit',
      }),
    );
  });

  it('still lets a staff account read a restaurant', async () => {
    await assertSucceeds(
      getDoc(doc(asStaff(), 'restaurants', OWNED_RESTAURANT)),
    );
  });

  /**
   * The association between a staff account and its restaurant (issue #1537).
   *
   * Three readers and no writer, which is the whole rule: the association only
   * means anything alongside the `staff` custom claim, and no client can write
   * a claim — so a client that could write this document could only ever
   * produce half of a grant.
   */
  it('lets a staff account read its own association', async () => {
    await assertSucceeds(getDoc(doc(asStaff(), 'restaurantStaff', STRANGER)));
  });

  it('lets the restaurant owner read the association of its staff', async () => {
    await assertSucceeds(getDoc(doc(asOwner(), 'restaurantStaff', STRANGER)));
  });

  it('lets an operator read any association', async () => {
    await assertSucceeds(
      getDoc(doc(asOperator(), 'restaurantStaff', STRANGER)),
    );
  });

  it('refuses a business account reading the staff of a restaurant it does not hold', async () => {
    await assertFails(
      getDoc(doc(asOtherBusiness(), 'restaurantStaff', STRANGER)),
    );
  });

  it('refuses a consumer account reading who works where', async () => {
    await assertFails(getDoc(doc(asConsumer(), 'restaurantStaff', STRANGER)));
  });

  it('refuses an account writing its own association', async () => {
    await assertFails(
      setDoc(doc(asStaff(), 'restaurantStaff', STRANGER), {
        userId: STRANGER,
        restaurantId: FOREIGN_RESTAURANT,
      }),
    );
  });

  it('refuses a restaurant owner writing an association by hand', async () => {
    await assertFails(
      setDoc(doc(asOwner(), 'restaurantStaff', CONSUMER), {
        userId: CONSUMER,
        restaurantId: OWNED_RESTAURANT,
      }),
    );
  });

  it('refuses an operator writing an association by hand', async () => {
    await assertFails(
      deleteDoc(doc(asOperator(), 'restaurantStaff', STRANGER)),
    );
  });

  /**
   * The acceptance criterion of issue #1097, written as rules rather than as
   * hidden UI: the editor routes are already closed to a staff account by
   * `ownedRestaurantGuard`, and a guard is a decision about what to render.
   * These are the same decision where it cannot be bypassed by a fetch.
   *
   * Every write a staff account could reach the room with, not one of them:
   * the room geometry, a table, a new table, deleting a table, and the
   * unpublished draft. The room and the table are the published plan the role
   * *reads*, which is exactly why the write needs proving separately - a rule
   * that widened `readsFloorPlan` into the write clause would pass every read
   * test in this file.
   */
  describe('the floor plan is read-only to staff', () => {
    const room = (): DocumentReference =>
      doc(asStaff(), 'restaurants', OWNED_RESTAURANT, 'rooms', OWNED_ROOM);

    const tables = (): CollectionReference =>
      collection(asStaff(), 'restaurants', OWNED_RESTAURANT, 'tables');

    it('refuses rearranging a room', async () => {
      await assertFails(
        updateDoc(room(), roomAtVersion(STORED_ROOM_VERSION + 1)),
      );
    });

    it('refuses adding a room', async () => {
      await assertFails(
        setDoc(
          doc(asStaff(), 'restaurants', OWNED_RESTAURANT, 'rooms', 'new-room'),
          roomAtVersion(1),
        ),
      );
    });

    it('refuses moving a table', async () => {
      await assertFails(
        updateDoc(doc(tables(), OWNED_TABLE), {
          position: { x: 100, y: 100 },
        }),
      );
    });

    it('refuses adding a table', async () => {
      await assertFails(addDoc(tables(), TABLE_FIXTURE));
    });

    /**
     * A delete is the write with no undo, and it is also what revokes the
     * table's printed QR token.
     */
    it('refuses deleting a table', async () => {
      await assertFails(deleteDoc(doc(tables(), OWNED_TABLE)));
    });

    /**
     * The draft is refused a read already; refused a write is the other half,
     * and it is the one that would let a staff account publish an arrangement
     * the owner never saw.
     */
    it('refuses writing the owner unpublished draft', async () => {
      await assertFails(
        setDoc(
          doc(
            asStaff(),
            'restaurants',
            OWNED_RESTAURANT,
            'rooms',
            OWNED_ROOM,
            'drafts',
            'current',
          ),
          draftAtRevision(STORED_DRAFT_REVISION + 1),
        ),
      );
    });
  });

  /**
   * The menu is the restaurant's own data and the role is an operational one.
   * A menu carries no owner field, so its rule reads the restaurant's - which
   * means the staff clause could only ever arrive here by someone widening
   * `ownsMenu`, and this is what would catch that.
   */
  it('refuses a staff account writing the menu', async () => {
    await assertFails(
      updateDoc(doc(asStaff(), 'menus', OWNED_MENU), { categories: [] }),
    );
  });

  /**
   * Hiring is the owner's, and a staff account adding staff is the escalation
   * the whole association is shaped to prevent: `addRestaurantStaff` refuses
   * the caller, and this refuses the write that would go round it.
   */
  it('refuses a staff account putting another account on its restaurant', async () => {
    await assertFails(
      setDoc(doc(asStaff(), 'restaurantStaff', CONSUMER), {
        userId: CONSUMER,
        restaurantId: OWNED_RESTAURANT,
      }),
    );
  });

  it('refuses a staff account deleting its own association', async () => {
    await assertFails(deleteDoc(doc(asStaff(), 'restaurantStaff', STRANGER)));
  });

  /**
   * "Revoking a staff member ends their access within one token refresh"
   * (issue #1097), and at the data layer it does not even take that long.
   *
   * `removeRestaurantStaff` writes two things: it drops the `staff` claim, and
   * it deletes the association. The claim lives in an ID token that stays
   * valid for up to an hour, so a revoked account keeps *saying* it is staff
   * until the token refreshes - which is why `worksAt()` requires both halves
   * rather than trusting the claim. This is that requirement under test: the
   * context below still carries the claim, exactly as a not-yet-refreshed
   * token would, and every read the role had is gone the moment the
   * association is.
   *
   * The remaining hour is a UI fact, not a data one: `roleGuard` returns the
   * account to the login page once the refreshed token arrives without the
   * claim.
   */
  describe('once the association is removed', () => {
    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await deleteDoc(doc(context.firestore(), 'restaurantStaff', STRANGER));
      });
    });

    it('ends the plan read that the claim alone would still allow', async () => {
      await assertFails(
        getDoc(
          doc(asStaff(), 'restaurants', OWNED_RESTAURANT, 'rooms', OWNED_ROOM),
        ),
      );
      await assertFails(
        getDocs(
          collection(asStaff(), 'restaurants', OWNED_RESTAURANT, 'tables'),
        ),
      );
    });

    it('ends the live state and visit reads too', async () => {
      await assertFails(
        getDoc(
          doc(
            asStaff(),
            'restaurants',
            OWNED_RESTAURANT,
            'tableStates',
            OWNED_TABLE,
          ),
        ),
      );
      await assertFails(
        getDocs(
          collection(asStaff(), 'restaurants', OWNED_RESTAURANT, 'visits'),
        ),
      );
    });

    /**
     * And the account is not locked out of BiteTribe, only out of this
     * restaurant's operational data. The restaurant document stays readable to
     * every signed-in account, as it is to any diner.
     */
    it('leaves the account its ordinary reads', async () => {
      await assertSucceeds(
        getDoc(doc(asStaff(), 'restaurants', OWNED_RESTAURANT)),
      );
    });
  });
});

describe('floor plans', () => {
  const roomDoc = (
    db: Firestore,
    restaurantId: string,
    roomId: string,
  ): DocumentReference => doc(db, 'restaurants', restaurantId, 'rooms', roomId);

  const tablesOf = (db: Firestore, restaurantId: string): CollectionReference =>
    collection(db, 'restaurants', restaurantId, 'tables');

  const draftDoc = (
    db: Firestore,
    restaurantId: string,
    roomId: string,
  ): DocumentReference =>
    doc(db, 'restaurants', restaurantId, 'rooms', roomId, 'drafts', 'current');

  describe('reads', () => {
    it('lets the owner load a room and query its tables', async () => {
      await assertSucceeds(
        getDoc(roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
      await assertSucceeds(
        getDocs(
          query(
            tablesOf(asOwner(), OWNED_RESTAURANT),
            where('roomId', '==', OWNED_ROOM),
          ),
        ),
      );
    });

    it('lets an operator read a plan for support', async () => {
      await assertSucceeds(
        getDoc(roomDoc(asOperator(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });

    /**
     * The acceptance criterion of issue #1081, and the reason this collection
     * departs from the file's "reads stay where they were": the plan is new, so
     * nothing regresses by starting closed, and a restaurant's interior layout
     * is not something every signed-in account should be able to enumerate.
     */
    it('refuses a business account reading a plan it does not hold', async () => {
      await assertFails(
        getDoc(roomDoc(asOtherBusiness(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
      await assertFails(getDocs(tablesOf(asOtherBusiness(), OWNED_RESTAURANT)));
    });

    it('refuses a consumer account reading a plan', async () => {
      await assertFails(
        getDoc(roomDoc(asConsumer(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });

    /**
     * Staff read the published plan, which is the clause issue #1081 parked
     * until there was a published state to give them (issue #1088). The room
     * document and the table documents are that state; the draft is not in
     * either, which is what makes this safe to open.
     */
    it('lets a staff account read the published plan of the restaurant it works at', async () => {
      await assertSucceeds(
        getDoc(roomDoc(asStaff(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
      await assertSucceeds(getDocs(tablesOf(asStaff(), OWNED_RESTAURANT)));
    });

    /**
     * The point of the whole split. A staff account reads the room and is
     * refused the arrangement the owner is halfway through, because the draft
     * is a document of its own with no staff clause on it.
     */
    it('refuses a staff account the draft of that same room', async () => {
      await assertFails(
        getDoc(draftDoc(asStaff(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });

    /**
     * Scoped to the restaurant the account works at, never to `staff` as a
     * role - a blanket clause would make the role a key to every restaurant's
     * interior in BiteTribe.
     */
    it('refuses a staff account the plan of a restaurant it does not work at', async () => {
      await assertFails(
        getDoc(roomDoc(asStaff(), FOREIGN_RESTAURANT, FOREIGN_ROOM)),
      );
    });

    it('lets the owner read its own draft', async () => {
      await assertSucceeds(
        getDoc(draftDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });

    /**
     * Support answers questions about the plan a restaurant is running, and an
     * owner's unpublished rearrangement is not that plan.
     */
    it('refuses an operator the draft, while leaving it the published room', async () => {
      await assertSucceeds(
        getDoc(roomDoc(asOperator(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
      await assertFails(
        getDoc(draftDoc(asOperator(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });
  });

  /**
   * The draft's own counter (GitHub issue #1088).
   *
   * The same successor rule as the room's `version`, on a separate field,
   * because an autosave writes this document every few seconds and a shared
   * counter would make each one read as a publish.
   */
  describe('the draft', () => {
    it('accepts a draft write carrying the successor of the stored revision', async () => {
      await assertSucceeds(
        setDoc(
          draftDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          draftAtRevision(STORED_DRAFT_REVISION + 1),
        ),
      );
    });

    it('refuses a draft write from a device that read an older revision', async () => {
      await assertFails(
        setDoc(
          draftDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          draftAtRevision(STORED_DRAFT_REVISION),
        ),
      );
      await assertFails(
        setDoc(
          draftDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          draftAtRevision(STORED_DRAFT_REVISION + 2),
        ),
      );
    });

    it('creates the first draft of a room at revision 1 and at no other', async () => {
      await assertSucceeds(
        setDoc(
          draftDoc(asOwner(), OWNED_RESTAURANT, 'terrace'),
          draftAtRevision(1),
        ),
      );
      await assertFails(
        setDoc(
          draftDoc(asOwner(), OWNED_RESTAURANT, 'gallery'),
          draftAtRevision(4),
        ),
      );
    });

    /** Discarding and publishing both end with "there is no draft", and
     * neither is a state a stale revision could make wrong. */
    it('lets the owner delete the draft whatever revision it is at', async () => {
      await assertSucceeds(
        deleteDoc(draftDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });

    it('refuses a business account the draft of a plan it does not hold', async () => {
      await assertFails(
        getDoc(draftDoc(asOtherBusiness(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
      await assertFails(
        setDoc(
          draftDoc(asOtherBusiness(), OWNED_RESTAURANT, OWNED_ROOM),
          draftAtRevision(STORED_DRAFT_REVISION + 1),
        ),
      );
    });
  });

  describe('writes', () => {
    it('lets the owner create a room at version 1', async () => {
      await assertSucceeds(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, 'terrace'),
          roomAtVersion(1),
        ),
      );
    });

    it('refuses a room created at any other version', async () => {
      await assertFails(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, 'terrace'),
          roomAtVersion(7),
        ),
      );
    });

    it('lets the owner place a table', async () => {
      await assertSucceeds(
        setDoc(doc(tablesOf(asOwner(), OWNED_RESTAURANT), 'table-13'), {
          ...TABLE_FIXTURE,
          label: '13',
        }),
      );
    });

    /**
     * `qrTokenId` is backend-owned (issue #1086). Naming it in the rules is
     * what stops an owner pointing their table at another restaurant's token,
     * or resurrecting one that was revoked - both of which are a printed code
     * resolving somewhere it should not.
     */
    it('refuses a client changing a table QR token', async () => {
      await assertFails(
        updateDoc(doc(tablesOf(asOwner(), OWNED_RESTAURANT), TOKENED_TABLE), {
          qrTokenId: REVOKED_TOKEN,
        }),
      );
    });

    it('refuses a client giving an untokened table a token', async () => {
      await assertFails(
        updateDoc(doc(tablesOf(asOwner(), OWNED_RESTAURANT), OWNED_TABLE), {
          qrTokenId: ACTIVE_TOKEN,
        }),
      );
    });

    it('refuses a table created carrying a token', async () => {
      await assertFails(
        setDoc(doc(tablesOf(asOwner(), OWNED_RESTAURANT), 'table-15'), {
          ...TABLE_FIXTURE,
          label: '15',
          qrTokenId: ACTIVE_TOKEN,
        }),
      );
    });

    /**
     * The half that has to keep working. The editor reads a table and writes it
     * back whole, token field included, so a rule comparing keys rather than
     * values would fail every ordinary save of a table that has a code.
     */
    it('accepts a table save that carries the token it read', async () => {
      await assertSucceeds(
        setDoc(doc(tablesOf(asOwner(), OWNED_RESTAURANT), TOKENED_TABLE), {
          ...TABLE_FIXTURE,
          label: '14',
          seats: 6,
          qrTokenId: ACTIVE_TOKEN,
        }),
      );
    });

    it('lets the owner delete a table and an empty room', async () => {
      await assertSucceeds(
        deleteDoc(doc(tablesOf(asOwner(), OWNED_RESTAURANT), OWNED_TABLE)),
      );
      await assertSucceeds(
        deleteDoc(roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM)),
      );
    });

    it('refuses a business account writing a plan it does not hold', async () => {
      await assertFails(
        updateDoc(roomDoc(asOtherBusiness(), OWNED_RESTAURANT, OWNED_ROOM), {
          ...roomAtVersion(STORED_ROOM_VERSION + 1),
        }),
      );
      await assertFails(
        setDoc(doc(tablesOf(asOtherBusiness(), OWNED_RESTAURANT), 'table-14'), {
          ...TABLE_FIXTURE,
          label: '14',
        }),
      );
    });

    it('refuses a room under a restaurant nobody holds', async () => {
      await assertFails(
        setDoc(
          roomDoc(asOwner(), 'unowned-restaurant', 'room-1'),
          roomAtVersion(1),
        ),
      );
    });

    /**
     * Editing the plan is restaurant maintenance, and `admin` never acquires
     * that by implication — see the operator note in the rules file. An
     * operator sees the plan and does not rearrange it.
     */
    it('refuses an operator editing a plan', async () => {
      await assertFails(
        setDoc(
          roomDoc(asOperator(), OWNED_RESTAURANT, OWNED_ROOM),
          roomAtVersion(STORED_ROOM_VERSION + 1),
        ),
      );
    });
  });

  describe('optimistic concurrency', () => {
    it('accepts a save carrying the successor of the stored version', async () => {
      await assertSucceeds(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          roomAtVersion(STORED_ROOM_VERSION + 1),
        ),
      );
    });

    /**
     * The conflict this issue exists for. The second device read the room at
     * version 3, the first device already saved 4, and the second device's save
     * still claims 4 — which is no longer the successor of what is stored, so
     * it is refused rather than quietly replacing a rearrangement it never saw.
     */
    it('refuses a save from a device that read an older version', async () => {
      await assertSucceeds(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          roomAtVersion(STORED_ROOM_VERSION + 1),
        ),
      );

      await assertFails(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          roomAtVersion(STORED_ROOM_VERSION + 1),
        ),
      );
    });

    it('refuses a save that leaves the version where it was', async () => {
      await assertFails(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          roomAtVersion(STORED_ROOM_VERSION),
        ),
      );
    });

    it('refuses a save that skips a version', async () => {
      await assertFails(
        setDoc(
          roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM),
          roomAtVersion(STORED_ROOM_VERSION + 2),
        ),
      );
    });

    /**
     * A partial write is a save too. Renaming the room without advancing the
     * version leaves the stored version in place, which is not its own
     * successor - so there is no way to touch a room without declaring which
     * version the change was made against.
     */
    it('refuses a partial update that does not advance the version', async () => {
      await assertFails(
        updateDoc(roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM), {
          name: 'Renamed without a version',
        }),
      );
    });

    /**
     * The layout split earning its keep: a geometry save writes the room
     * document and nothing else, so the table documents the QR tokens, visits
     * and orders point at come through a rearrangement untouched.
     */
    it('leaves table documents untouched when the room geometry is saved', async () => {
      const before = await getDoc(
        doc(tablesOf(asOwner(), OWNED_RESTAURANT), OWNED_TABLE),
      );

      await assertSucceeds(
        setDoc(roomDoc(asOwner(), OWNED_RESTAURANT, OWNED_ROOM), {
          ...roomAtVersion(STORED_ROOM_VERSION + 1),
          objects: [],
        }),
      );

      const after = await getDoc(
        doc(tablesOf(asOwner(), OWNED_RESTAURANT), OWNED_TABLE),
      );

      expect(after.data()).toEqual(before.data());
      expect(after.data()).toEqual(TABLE_FIXTURE);
    });
  });
});

describe('live table state', () => {
  const stateDoc = (db: Firestore, restaurantId: string): DocumentReference =>
    doc(db, 'restaurants', restaurantId, 'tableStates', OWNED_TABLE);

  const transitions = (
    db: Firestore,
    restaurantId: string,
  ): CollectionReference =>
    collection(db, 'restaurants', restaurantId, 'tableStateTransitions');

  /**
   * Reads follow the published plan exactly (issue #1092). A table's live state
   * is worth no more protection than the table and no less, and two lists of
   * readers for one room would drift.
   */
  describe('reads', () => {
    it('lets the staff of this restaurant read the state and the history', async () => {
      await assertSucceeds(getDoc(stateDoc(asStaff(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(transitions(asStaff(), OWNED_RESTAURANT)));
    });

    it('lets the owner and an operator read them', async () => {
      await assertSucceeds(getDoc(stateDoc(asOwner(), OWNED_RESTAURANT)));
      await assertSucceeds(getDoc(stateDoc(asOperator(), OWNED_RESTAURANT)));
    });

    it('refuses a business account that does not hold this restaurant', async () => {
      await assertFails(getDoc(stateDoc(asOtherBusiness(), OWNED_RESTAURANT)));
      await assertFails(
        getDocs(transitions(asOtherBusiness(), OWNED_RESTAURANT)),
      );
    });

    it('refuses a consumer account', async () => {
      await assertFails(getDoc(stateDoc(asConsumer(), OWNED_RESTAURANT)));
    });
  });

  /**
   * **The half that matters.** Two hosts tapping "seat" on one table in the
   * same second is the case the feature is built around, and a client write
   * here would be the way round the transaction that resolves it. So there is
   * not one - not for staff, not for the owner, not for the operator.
   * `transitionTableState` writes through the Admin SDK, which bypasses rules.
   */
  describe('writes', () => {
    it('refuses a staff account writing a table state', async () => {
      await assertFails(
        setDoc(stateDoc(asStaff(), OWNED_RESTAURANT), {
          tableId: OWNED_TABLE,
          restaurantId: OWNED_RESTAURANT,
          status: 'available',
          since: 1789030900000,
          updatedByUserId: STRANGER,
        }),
      );
    });

    it('refuses the owner and the operator the same write', async () => {
      await assertFails(
        updateDoc(stateDoc(asOwner(), OWNED_RESTAURANT), {
          status: 'available',
        }),
      );
      await assertFails(
        updateDoc(stateDoc(asOperator(), OWNED_RESTAURANT), {
          status: 'available',
        }),
      );
    });

    it('refuses the owner deleting a table state', async () => {
      await assertFails(deleteDoc(stateDoc(asOwner(), OWNED_RESTAURANT)));
    });

    /**
     * A disputed table is answered by a history nobody could have edited
     * afterwards, so the audit trail refuses an appended entry as firmly as it
     * refuses a rewritten one.
     */
    it('refuses anyone appending to or rewriting the audit trail', async () => {
      await assertFails(
        addDoc(transitions(asStaff(), OWNED_RESTAURANT), {
          tableId: OWNED_TABLE,
          restaurantId: OWNED_RESTAURANT,
          from: 'occupied',
          to: 'available',
          actorUserId: STRANGER,
          actorRoles: ['staff'],
          at: 1789030900000,
          atIso: '2026-09-10T09:01:40.000Z',
        }),
      );
      await assertFails(
        updateDoc(
          doc(transitions(asOwner(), OWNED_RESTAURANT), STORED_TRANSITION),
          { to: 'available' },
        ),
      );
      await assertFails(
        deleteDoc(
          doc(transitions(asOwner(), OWNED_RESTAURANT), STORED_TRANSITION),
        ),
      );
    });
  });
});

describe('table visits', () => {
  const visits = (db: Firestore, restaurantId: string): CollectionReference =>
    collection(db, 'restaurants', restaurantId, 'visits');

  const visitDoc = (db: Firestore, restaurantId: string): DocumentReference =>
    doc(visits(db, restaurantId), STORED_VISIT);

  /**
   * Reads follow the published plan, the same list as the tables and their
   * live state, so the staff view follows the `visitId` on a state document it
   * is already subscribed to without a callable in the way.
   */
  describe('reads', () => {
    it('lets the staff of this restaurant read a visit', async () => {
      const snapshot = await assertSucceeds(
        getDoc(visitDoc(asStaff(), OWNED_RESTAURANT)),
      );

      expect(snapshot.data()).toMatchObject({
        tableId: OWNED_TABLE,
        status: 'open',
        guestCount: 4,
      });
    });

    it('lets the owner and an operator read them', async () => {
      await assertSucceeds(getDocs(visits(asOwner(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(visits(asOperator(), OWNED_RESTAURANT)));
    });

    it('refuses a business account that does not hold this restaurant', async () => {
      await assertFails(getDocs(visits(asOtherBusiness(), OWNED_RESTAURANT)));
    });

    /**
     * A guest reading their own visit is issue #1072, which has a scanned
     * session to scope it with. Until then this is staff-side data.
     */
    it('refuses a consumer account', async () => {
      await assertFails(getDoc(visitDoc(asConsumer(), OWNED_RESTAURANT)));
    });
  });

  /**
   * **The half that matters.** A client able to write here could open a second
   * visit at a table that already has one, and the orders of issue #1072 and
   * the bill of issue #1073 hang from the visit - a party billed for the next
   * party's dinner is what that hole looks like from the dining room.
   */
  describe('writes', () => {
    const openVisit = {
      id: 'forged-visit',
      restaurantId: OWNED_RESTAURANT,
      tableId: OWNED_TABLE,
      status: 'open',
      openedAt: 1789030900000,
      openedByUserId: STRANGER,
    };

    it('refuses a staff account opening a visit', async () => {
      await assertFails(addDoc(visits(asStaff(), OWNED_RESTAURANT), openVisit));
      await assertFails(
        setDoc(visitDoc(asStaff(), OWNED_RESTAURANT), openVisit),
      );
    });

    it('refuses the owner and the operator the same write', async () => {
      await assertFails(addDoc(visits(asOwner(), OWNED_RESTAURANT), openVisit));
      await assertFails(
        addDoc(visits(asOperator(), OWNED_RESTAURANT), openVisit),
      );
    });

    it('refuses closing a visit from a client', async () => {
      await assertFails(
        updateDoc(visitDoc(asStaff(), OWNED_RESTAURANT), {
          status: 'closed',
          closedAt: 1789030900000,
          closedByUserId: STRANGER,
        }),
      );
    });

    /**
     * A visit is the receipt context of stage 4, so a restaurant cannot delete
     * the evening it is later asked about.
     */
    it('refuses the owner deleting a visit', async () => {
      await assertFails(deleteDoc(visitDoc(asOwner(), OWNED_RESTAURANT)));
    });
  });
});

describe('table sessions', () => {
  const sessions = (db: Firestore, restaurantId: string): CollectionReference =>
    collection(db, 'restaurants', restaurantId, 'tableSessions');

  const sessionDoc = (db: Firestore, sessionId: string): DocumentReference =>
    doc(sessions(db, OWNED_RESTAURANT), sessionId);

  describe('the guest reads their own', () => {
    /**
     * The whole reason a guest signs in anonymously rather than being handed an
     * opaque secret to replay: with a uid, the phone derives the document name
     * and subscribes to it, and the screen that says "the restaurant has
     * confirmed your table" is a realtime listener rather than a poll against a
     * callable.
     */
    it('lets a guest read the session named after them', async () => {
      const snapshot = await assertSucceeds(
        getDoc(sessionDoc(asTableGuest(), CONSUMER_SESSION)),
      );

      expect(snapshot.data()).toMatchObject({
        guestUserId: CONSUMER,
        status: 'active',
        visitId: STORED_VISIT,
      });
    });

    /**
     * The uid is read off the stored document rather than off the path, so a
     * guest who guesses a document name still fails the clause. The friend at
     * the same table is the case that has to fail: the name is derivable from a
     * table id the guest knows and a uid they might.
     */
    it('refuses a guest the session of the friend beside them', async () => {
      await assertFails(getDoc(sessionDoc(asConsumer(), OTHER_GUEST_SESSION)));
    });

    /**
     * `get` and not `list`. One query would hand a guest everybody at their
     * table, and the next one every table in the restaurant - which is the
     * enumeration defence the QR tokens are built on, applied to the people.
     */
    it('refuses a guest listing the collection', async () => {
      await assertFails(getDocs(sessions(asConsumer(), OWNED_RESTAURANT)));
    });

    it('refuses an unauthenticated reader entirely', async () => {
      await assertFails(getDoc(sessionDoc(signedOut(), CONSUMER_SESSION)));
    });
  });

  describe('staff read them', () => {
    /**
     * A pending session is a signal to the people on the floor, so it goes to
     * whoever reads the floor plan - the same list as the tables, their live
     * state and the visits. Two lists of readers for one dining room would
     * drift.
     */
    it('lets staff, the owner and an operator list them', async () => {
      await assertSucceeds(getDocs(sessions(asStaff(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(sessions(asOwner(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(sessions(asOperator(), OWNED_RESTAURANT)));
    });

    it('refuses a business account that does not hold this restaurant', async () => {
      await assertFails(getDocs(sessions(asOtherBusiness(), OWNED_RESTAURANT)));
    });
  });

  /**
   * **The half that matters.** A client able to write here could set its own
   * status to `active` and name any visit it liked - which is the whole of what
   * the pending signal exists to prevent: somebody who never got up from their
   * sofa ordering at a table in a restaurant.
   */
  describe('writes', () => {
    const forged = {
      id: 'forged-session',
      restaurantId: OWNED_RESTAURANT,
      tableId: OWNED_TABLE,
      guestUserId: CONSUMER,
      status: 'active',
      visitId: STORED_VISIT,
      startedAt: 1789030900000,
      lastActiveAt: 1789030900000,
      isAnonymousGuest: true,
    };

    it('refuses a guest creating a session for themselves', async () => {
      await assertFails(
        addDoc(sessions(asConsumer(), OWNED_RESTAURANT), forged),
      );
      await assertFails(
        setDoc(sessionDoc(asConsumer(), 'forged-session'), forged),
      );
    });

    /**
     * The one a rule that only checked ownership would let through: the guest
     * owns this document, and promoting it from `pending` to `active` is
     * exactly the confirmation staff are supposed to give.
     */
    it('refuses a guest activating their own pending session', async () => {
      await assertFails(
        updateDoc(sessionDoc(asConsumer(), CONSUMER_SESSION), {
          status: 'active',
          visitId: STORED_VISIT,
        }),
      );
    });

    it('refuses a guest leaving by writing the document', async () => {
      await assertFails(
        updateDoc(sessionDoc(asConsumer(), CONSUMER_SESSION), {
          status: 'left',
          endedAt: 1789030900000,
        }),
      );
      await assertFails(deleteDoc(sessionDoc(asConsumer(), CONSUMER_SESSION)));
    });

    it('refuses staff, the owner and the operator the same writes', async () => {
      await assertFails(addDoc(sessions(asStaff(), OWNED_RESTAURANT), forged));
      await assertFails(addDoc(sessions(asOwner(), OWNED_RESTAURANT), forged));
      await assertFails(
        addDoc(sessions(asOperator(), OWNED_RESTAURANT), forged),
      );
      await assertFails(deleteDoc(sessionDoc(asOwner(), CONSUMER_SESSION)));
    });
  });
});

describe('table orders', () => {
  const orders = (db: Firestore): CollectionReference =>
    collection(
      db,
      'restaurants',
      OWNED_RESTAURANT,
      'visits',
      STORED_VISIT,
      'orders',
    );

  const orderDoc = (db: Firestore, orderId: string): DocumentReference =>
    doc(orders(db), orderId);

  describe('the guest reads their own', () => {
    /**
     * The order id comes back from the callable that wrote it, so a guest
     * watching their dinner needs no query at all - which is what lets the
     * clause be `get` alone.
     */
    it('lets a guest read the order they placed', async () => {
      const snapshot = await assertSucceeds(
        getDoc(orderDoc(asTableGuest(), CONSUMER_ORDER)),
      );

      expect(snapshot.data()).toMatchObject({
        guestUserId: CONSUMER,
        status: 'submitted',
        total: 12,
      });
    });

    /**
     * The uid is read off the stored document, so the friend at the same table
     * fails the clause even though they are in the same visit and the document
     * name is one a guest could guess.
     */
    it('refuses a guest the order of the friend beside them', async () => {
      await assertFails(getDoc(orderDoc(asConsumer(), OTHER_GUEST_ORDER)));
    });

    /**
     * The `list` issue #1104 added, and the constraint that admits it.
     *
     * A status screen that survives a reload holds no order ids: they are
     * generated, so there is nothing to derive them from. The query is
     * therefore how the guest finds their own orders again - and the `where`
     * on their uid is not a filter over the answer but the condition the rule
     * is proved against.
     */
    it('lets a guest list the orders that name them', async () => {
      const snapshot = await assertSucceeds(
        getDocs(
          query(orders(asTableGuest()), where('guestUserId', '==', CONSUMER)),
        ),
      );

      expect(snapshot.docs.map((entry) => entry.id)).toEqual([CONSUMER_ORDER]);
    });

    /**
     * The rest of the party's dinner, refused whole rather than filtered.
     * Firestore admits a query only when its constraints prove every document
     * it could return satisfies the rule, so a guest who drops the `where`
     * gets an error and never a shortened list.
     */
    it('refuses a guest listing every order of their visit', async () => {
      await assertFails(getDocs(orders(asConsumer())));
    });

    it('refuses a guest listing the orders of the friend beside them', async () => {
      await assertFails(
        getDocs(
          query(orders(asConsumer()), where('guestUserId', '==', OTHER_GUEST)),
        ),
      );
    });

    it('refuses an unauthenticated reader the same query', async () => {
      await assertFails(
        getDocs(
          query(orders(signedOut()), where('guestUserId', '==', CONSUMER)),
        ),
      );
    });

    it('refuses an unauthenticated reader entirely', async () => {
      await assertFails(getDoc(orderDoc(signedOut(), CONSUMER_ORDER)));
    });
  });

  /**
   * The staff queue's read (GitHub issue #1105).
   *
   * A collection-group query, because tonight's orders are spread over one
   * subcollection per party and a listener per visit would be attached and
   * detached on every seating and every clearing. The match has no
   * `{restaurantId}` in its path, so the rule reads the field off the document
   * - which makes the `where` the permission rather than a filter over the
   * answer, exactly as the guest's own `list` works one block up.
   */
  describe('the staff queue lists every open order of one restaurant', () => {
    const openOrders = (db: Firestore): Query<DocumentData> =>
      query(
        collectionGroup(db, 'orders'),
        where('restaurantId', '==', OWNED_RESTAURANT),
        where('status', 'in', ['submitted', 'accepted', 'preparing']),
      );

    it('lets staff, the owner and an operator run it', async () => {
      await assertSucceeds(getDocs(openOrders(asStaff())));
      await assertSucceeds(getDocs(openOrders(asOwner())));
      await assertSucceeds(getDocs(openOrders(asOperator())));
    });

    it('returns the orders of that restaurant and no others', async () => {
      const snapshot = await assertSucceeds(getDocs(openOrders(asStaff())));

      expect(snapshot.docs.length).toBeGreaterThan(0);
      snapshot.docs.forEach((entry) => {
        expect(entry.data()['restaurantId']).toBe(OWNED_RESTAURANT);
      });
    });

    /**
     * Without the constraint the query could return any order in BiteTribe, so
     * it is refused whole. This is the assertion that makes the rule a rule
     * rather than a habit of one call site.
     */
    it('refuses the same query with no restaurant named', async () => {
      await assertFails(getDocs(collectionGroup(asStaff(), 'orders')));
    });

    it('refuses a business account that does not hold the restaurant', async () => {
      await assertFails(getDocs(openOrders(asOtherBusiness())));
    });

    it('refuses a guest and a signed-out reader', async () => {
      await assertFails(getDocs(openOrders(asConsumer())));
      await assertFails(getDocs(openOrders(signedOut())));
    });
  });

  describe('staff read them', () => {
    it('lets staff, the owner and an operator list them', async () => {
      await assertSucceeds(getDocs(orders(asStaff())));
      await assertSucceeds(getDocs(orders(asOwner())));
      await assertSucceeds(getDocs(orders(asOperator())));
    });

    it('refuses a business account that does not hold this restaurant', async () => {
      await assertFails(getDocs(orders(asOtherBusiness())));
    });
  });

  /**
   * **The half that matters.** A client able to write here could name its own
   * prices, which is the one thing the whole revalidation in `submitTableOrder`
   * exists to prevent - and, one field over, mark somebody else's dinner
   * served.
   */
  describe('writes', () => {
    const forged = {
      id: 'forged-order',
      restaurantId: OWNED_RESTAURANT,
      visitId: STORED_VISIT,
      tableId: OWNED_TABLE,
      sessionId: CONSUMER_SESSION,
      guestUserId: CONSUMER,
      status: 'submitted',
      lines: [
        {
          menuItemId: 'item-margherita',
          name: 'Margherita',
          price: 0,
          currency: 'EUR',
          quantity: 1,
        },
      ],
      currency: 'EUR',
      total: 0,
      submittedAt: 1789030900000,
      statusChangedAt: 1789030900000,
    };

    it('refuses a guest placing an order by writing the document', async () => {
      await assertFails(addDoc(orders(asConsumer()), forged));
      await assertFails(setDoc(orderDoc(asConsumer(), 'forged-order'), forged));
    });

    /**
     * The one a rule that only checked ownership would let through: the guest
     * owns this document, and the price on it is the whole point of the
     * backend checking prices at all.
     */
    it('refuses a guest repricing the order they placed', async () => {
      await assertFails(
        updateDoc(orderDoc(asConsumer(), CONSUMER_ORDER), { total: 0 }),
      );
    });

    /**
     * The status lifecycle is a restaurant's decision about its own kitchen,
     * made through the staff callable of issue #1105. A guest able to write it
     * could mark their own dinner served.
     */
    it('refuses a guest moving their own order along the lifecycle', async () => {
      await assertFails(
        updateDoc(orderDoc(asConsumer(), CONSUMER_ORDER), {
          status: 'served',
          statusChangedAt: 1789030900000,
        }),
      );
    });

    it('refuses staff, the owner and the operator the same writes', async () => {
      await assertFails(addDoc(orders(asStaff()), forged));
      await assertFails(
        updateDoc(orderDoc(asStaff(), CONSUMER_ORDER), { status: 'accepted' }),
      );
      await assertFails(deleteDoc(orderDoc(asOwner(), CONSUMER_ORDER)));
      await assertFails(addDoc(orders(asOperator()), forged));
    });
  });
});

describe('table assistance requests', () => {
  const requests = (db: Firestore, restaurantId: string): CollectionReference =>
    collection(db, 'restaurants', restaurantId, 'assistanceRequests');

  const requestDoc = (db: Firestore, requestId: string): DocumentReference =>
    doc(requests(db, OWNED_RESTAURANT), requestId);

  describe('the guest reads the one they asked for', () => {
    /**
     * The whole of "the guest sees that their request was received and then
     * acknowledged": the phone derives the document name from the table and the
     * kind it asked for, and watches it. No callable and no poll.
     */
    it('lets a guest read the signal they are named on', async () => {
      const snapshot = await assertSucceeds(
        getDoc(requestDoc(asTableGuest(), CONSUMER_CALL)),
      );

      expect(snapshot.data()).toMatchObject({
        kind: 'callStaff',
        status: 'open',
        tableId: OWNED_TABLE,
      });
    });

    /**
     * The reader list is read off the *stored* document, so a guest who guesses
     * a document name still fails the clause. The name is derivable from a
     * table id and a kind from a list of two, which is exactly why the uid has
     * to be in the document rather than in the path.
     */
    it('refuses a guest a signal raised at another table', async () => {
      await assertFails(getDoc(requestDoc(asConsumer(), OTHER_CALL)));
    });

    /**
     * A missing document is readable, and has to be: the phone subscribes when
     * the ordering screen opens and the guest may never tap anything. A denied
     * read would detach the listener and leave the screen reporting itself out
     * of date for the whole meal.
     */
    it('lets a guest watch a signal that has never been raised', async () => {
      const snapshot = await assertSucceeds(
        getDoc(
          requestDoc(
            asTableGuest(),
            `${OWNED_TABLE.length}_${OWNED_TABLE}_requestBill`,
          ),
        ),
      );

      expect(snapshot.exists()).toBe(false);
    });

    /**
     * `get` and not `list`, for the reason the sessions are: one query would
     * hand a guest every table in the restaurant that is calling, which is the
     * shape of the room and who is in it.
     */
    it('refuses a guest listing the collection', async () => {
      await assertFails(getDocs(requests(asConsumer(), OWNED_RESTAURANT)));
    });

    it('refuses an unauthenticated reader entirely', async () => {
      await assertFails(getDoc(requestDoc(signedOut(), CONSUMER_CALL)));
    });
  });

  describe('staff read them', () => {
    /**
     * The whole collection with no `where`, which is what the derived document
     * name buys: two documents per table means the room view and the queue can
     * read it entire, with no collection-group match and no index to deploy.
     */
    it('lets staff, the owner and an operator list them', async () => {
      await assertSucceeds(getDocs(requests(asStaff(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(requests(asOwner(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(requests(asOperator(), OWNED_RESTAURANT)));
    });

    it('refuses a business account that does not hold this restaurant', async () => {
      await assertFails(getDocs(requests(asOtherBusiness(), OWNED_RESTAURANT)));
    });
  });

  /**
   * **The half that matters.** A guest able to write here could raise a signal
   * at a table they are not sitting at, clear their own to get round the
   * cooldown, or forge the `requestedAt` the whole rate limit is measured from.
   */
  describe('writes', () => {
    const forged = {
      id: 'forged-request',
      restaurantId: OWNED_RESTAURANT,
      tableId: OWNED_TABLE,
      kind: 'callStaff',
      status: 'open',
      requestedAt: 1789030900000,
      lastRequestedAt: 1789030900000,
      requestedByUserIds: [CONSUMER],
    };

    it('refuses a guest raising one for themselves', async () => {
      await assertFails(
        addDoc(requests(asConsumer(), OWNED_RESTAURANT), forged),
      );
      await assertFails(
        setDoc(requestDoc(asConsumer(), 'forged-request'), forged),
      );
    });

    /**
     * The one a rule that only checked the reader list would let through: the
     * guest is named on this document, and clearing it is how they would ask
     * again inside the minute.
     */
    it('refuses a guest acknowledging or deleting their own', async () => {
      await assertFails(
        updateDoc(requestDoc(asConsumer(), CONSUMER_CALL), {
          status: 'acknowledged',
          acknowledgedAt: 1789030910000,
          acknowledgedByUserId: CONSUMER,
        }),
      );
      await assertFails(deleteDoc(requestDoc(asConsumer(), CONSUMER_CALL)));
    });

    /**
     * Staff clear a signal through `acknowledgeTableAssistance` and nowhere
     * else, so that when a table asked is a number nobody on the floor can
     * rewrite - which is the one figure a complaint about slow service turns
     * on.
     */
    it('refuses staff, the owner and the operator the same writes', async () => {
      await assertFails(
        updateDoc(requestDoc(asStaff(), CONSUMER_CALL), {
          status: 'acknowledged',
        }),
      );
      await assertFails(
        updateDoc(requestDoc(asOwner(), CONSUMER_CALL), {
          requestedAt: 1789031900000,
        }),
      );
      await assertFails(deleteDoc(requestDoc(asOperator(), CONSUMER_CALL)));
    });
  });
});

describe('scan anomalies', () => {
  const anomalies = (
    db: Firestore,
    restaurantId: string,
  ): CollectionReference =>
    collection(db, 'restaurants', restaurantId, 'scanAnomalies');

  const anomalyDoc = (db: Firestore, anomalyId: string): DocumentReference =>
    doc(anomalies(db, OWNED_RESTAURANT), anomalyId);

  describe('staff read them', () => {
    /**
     * The whole collection with no `where`, which is what the derived document
     * name buys here as it does for the signals beside it: one document per
     * table per kind means the staff screen reads it entire, with no
     * collection-group match and no index to deploy.
     */
    it('lets staff, the owner and an operator list them', async () => {
      await assertSucceeds(getDocs(anomalies(asStaff(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(anomalies(asOwner(), OWNED_RESTAURANT)));
      await assertSucceeds(getDocs(anomalies(asOperator(), OWNED_RESTAURANT)));
    });

    it('refuses a business account that does not hold this restaurant', async () => {
      await assertFails(
        getDocs(anomalies(asOtherBusiness(), OWNED_RESTAURANT)),
      );
    });
  });

  /**
   * **Where this differs from the signals it otherwise copies.** A guest is
   * admitted to an assistance request because they raised it and are owed the
   * answer. An anomaly is something said *about* their scan, and handing them a
   * way to find out whether they tripped one would hand an attacker the
   * feedback loop for tuning around it.
   */
  describe('no guest reads them', () => {
    it('refuses the guest whose own table the row names', async () => {
      await assertFails(getDoc(anomalyDoc(asConsumer(), RATE_LIMITED_ANOMALY)));
    });

    it('refuses an unauthenticated reader entirely', async () => {
      await assertFails(getDoc(anomalyDoc(signedOut(), RATE_LIMITED_ANOMALY)));
    });
  });

  /**
   * **The half that matters.** This collection is the only record a restaurant
   * has that its codes are being worked on. A client able to write here could
   * raise a row against a table it has nothing to do with - or rewrite the
   * `firstSeenAt` and the `count` on one it would like to look ordinary.
   */
  describe('writes', () => {
    const forged = {
      id: RATE_LIMITED_ANOMALY,
      restaurantId: OWNED_RESTAURANT,
      tableId: OWNED_TABLE,
      tableLabel: '12',
      kind: 'rateLimited',
      status: 'open',
      firstSeenAt: 1789030900000,
      lastSeenAt: 1789030900000,
      count: 1,
    };

    it('refuses a guest raising or clearing one', async () => {
      await assertFails(
        setDoc(anomalyDoc(asConsumer(), 'forged-anomaly'), forged),
      );
      await assertFails(
        updateDoc(anomalyDoc(asConsumer(), RATE_LIMITED_ANOMALY), {
          status: 'dismissed',
        }),
      );
    });

    /**
     * Staff clear a row through `dismissScanAnomaly` and nowhere else, so that
     * how long a code has been hammered and how often is a figure nobody on the
     * floor can quietly reset.
     */
    it('refuses staff, the owner and the operator the same writes', async () => {
      await assertFails(
        updateDoc(anomalyDoc(asStaff(), RATE_LIMITED_ANOMALY), {
          status: 'dismissed',
        }),
      );
      await assertFails(
        updateDoc(anomalyDoc(asOwner(), RATE_LIMITED_ANOMALY), { count: 0 }),
      );
      await assertFails(
        deleteDoc(anomalyDoc(asOperator(), RATE_LIMITED_ANOMALY)),
      );
    });
  });
});

describe('AI explanations and counters', () => {
  const explanation = (db: Firestore): DocumentReference =>
    doc(db, 'biteExplanations', 'consumer-bite_tr');
  const usage = (db: Firestore): DocumentReference =>
    doc(db, 'aiUsage', CONSUMER);

  /**
   * Server-only (issue #2106): `explainBite` decides whether a kept
   * explanation still fits the Bite and counts a new one against the
   * allowance, so a client that could read the cache would skip the first,
   * and one that could write it would put its own text in front of every
   * later reader.
   */
  it('refuses every reader there is', async () => {
    for (const db of [
      signedOut(),
      asConsumer(),
      asStranger(),
      asTableGuest(),
    ]) {
      await assertFails(getDoc(explanation(db)));
      await assertFails(getDoc(usage(db)));
    }
    await assertFails(getDocs(collection(asConsumer(), 'biteExplanations')));
  });

  it('refuses every writer there is', async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'biteExplanations', 'consumer-bite_de'), {
        biteId: 'consumer-bite',
        dishName: 'Mantı',
        status: 'ok',
      }),
    );
    await assertFails(
      updateDoc(explanation(asConsumer()), { whatItIs: 'Anything at all.' }),
    );
    await assertFails(deleteDoc(explanation(asConsumer())));
    await assertFails(setDoc(usage(asConsumer()), { explanations: 0 }));
  });
});

describe('content-check verdicts', () => {
  const verdict = (db: Firestore): DocumentReference =>
    doc(db, 'contentChecks', 'a'.repeat(64));

  /**
   * Server-only (issue #1610): a client that could write a verdict would mark
   * its own text as allowed before posting it, and one that could read them
   * could probe which texts pass.
   */
  it('refuses every reader and writer there is', async () => {
    for (const db of [signedOut(), asConsumer(), asStranger(), asOperator()]) {
      await assertFails(getDoc(verdict(db)));
    }
    await assertFails(setDoc(verdict(asConsumer()), { category: 'none' }));
    await assertFails(
      setDoc(doc(asConsumer(), 'contentChecks', 'b'.repeat(64)), {
        category: 'none',
      }),
    );
  });
});

describe('migration progress', () => {
  const run = (db: Firestore): DocumentReference =>
    doc(db, 'migrationRuns', 'image-moderation-report');

  /**
   * Server-only (issue #2143): the stored-photo backfill keeps where it got
   * to here, and the documents it found refused. A client that could write
   * it could mark a report finished, or skip the photos it holds.
   */
  it('refuses every reader and writer there is', async () => {
    for (const db of [signedOut(), asConsumer(), asStranger(), asOperator()]) {
      await assertFails(getDoc(run(db)));
      await assertFails(setDoc(run(db), { completedAt: 1 }));
    }
  });
});

describe('identity-provider avatars waiting for the check', () => {
  /**
   * Server-only (issue #2140): a client that could queue an avatar would point
   * the mirror at an image of its choosing.
   */
  it('refuses every reader and writer there is', async () => {
    for (const db of [signedOut(), asConsumer(), asStranger(), asOperator()]) {
      await assertFails(getDoc(doc(db, 'identityAvatars', CONSUMER)));
    }
    await assertFails(
      setDoc(doc(asConsumer(), 'identityAvatars', CONSUMER), {
        sourceUrl: 'https://lh3.googleusercontent.com/a/avatar',
      }),
    );
  });
});

/** GitHub issue #2318: the backend's record of the owners' daily push. */
describe('restaurant follower pushes', () => {
  it('refuses every client, reading or writing', async () => {
    for (const db of [asConsumer(), asOwner(), asOperator()]) {
      const ref = doc(db, 'restaurantFollowerPushes', OWNED_RESTAURANT);

      await assertFails(getDoc(ref));
      await assertFails(setDoc(ref, { lastSentAtTimestamp: 0 }));
    }
  });
});

/** GitHub issue #2540: the backend's record of the year recap's push. */
describe('year recap pushes', () => {
  it('refuses every client, reading or writing', async () => {
    for (const db of [asConsumer(), asOwner(), asOperator()]) {
      const ref = doc(db, 'yearRecapPushes', '2026');

      await assertFails(getDoc(ref));
      await assertFails(setDoc(ref, { year: 2026 }));
    }
  });
});

describe('scan rate limits', () => {
  const counter = (db: Firestore): DocumentReference =>
    doc(db, 'scanRateLimits', 'token_ABCDEFGH_1789030860000');

  /**
   * The one collection in this file that nobody reads, including the operator.
   *
   * A readable counter is a readable answer to "how much of my allowance is
   * left", which turns a limit that has to be discovered by tripping it - and
   * tripping it raises a row a restaurant sees - into one that can be run right
   * up to and never crossed. The `ip` dimension also names a bucket derived
   * from an address, which a restaurant's staff have no business reading even
   * as a hash.
   */
  it('refuses every reader there is', async () => {
    await assertFails(getDoc(counter(signedOut())));
    await assertFails(getDoc(counter(asConsumer())));
    await assertFails(getDoc(counter(asStaff())));
    await assertFails(getDoc(counter(asOwner())));
    await assertFails(getDoc(counter(asOperator())));
  });

  it('refuses every writer there is', async () => {
    await assertFails(setDoc(counter(asConsumer()), { count: 0 }));
    await assertFails(updateDoc(counter(asOwner()), { count: 0 }));
    await assertFails(deleteDoc(counter(asOperator())));
  });
});

describe('new user follow-up', () => {
  const documents = (db: Firestore): DocumentReference[] => [
    doc(db, 'config', 'newUserFollowUp'),
    doc(db, 'newUserFollowUps', CONSUMER),
    doc(db, 'newUserWeekFollowUps', CONSUMER),
    doc(db, 'newUserMonthFollowUps', CONSUMER),
    doc(db, 'emailOptOuts', 'opt-out-token-1'),
  ];

  /**
   * Closed to every client, the account's own included (issues #1707,
   * #1874, #1894). A
   * readable opt-out token would let anybody who saw one unsubscribe somebody
   * else, and the claim and the picks are the mail job's bookkeeping.
   */
  it('refuses every reader there is', async () => {
    for (const db of [asConsumer(), asOperator(), signedOut()]) {
      for (const reference of documents(db)) {
        await assertFails(getDoc(reference));
      }
    }
  });

  it('refuses every writer there is', async () => {
    for (const reference of documents(asConsumer())) {
      await assertFails(setDoc(reference, { status: 'sent' }));
    }
    for (const reference of documents(asOperator())) {
      await assertFails(deleteDoc(reference));
    }
  });
});

describe('table qr tokens', () => {
  const tokens = (db: Firestore): CollectionReference =>
    collection(db, 'tableTokens');

  /**
   * The one collection an unauthenticated client may read, and the reason it
   * is top-level: a guest scanning a code at a table has no session, and the
   * scan is what establishes which restaurant they would be signing in to.
   */
  it('lets a guest with no session resolve a token in one read', async () => {
    const snapshot = await assertSucceeds(
      getDoc(doc(tokens(signedOut()), ACTIVE_TOKEN)),
    );

    expect(snapshot.data()).toMatchObject({
      restaurantId: OWNED_RESTAURANT,
      roomId: OWNED_ROOM,
      tableId: TOKENED_TABLE,
      tableLabel: '14',
      status: 'active',
    });
  });

  /**
   * A revoked token is still a document, so the scan resolves to "no longer
   * valid" rather than to nothing. Deleting it would make a retired table's
   * sticker indistinguishable from a code that was never issued.
   */
  it('resolves a revoked token to a document that says so', async () => {
    const snapshot = await assertSucceeds(
      getDoc(doc(tokens(signedOut()), REVOKED_TOKEN)),
    );

    expect(snapshot.data()).toMatchObject({ status: 'revoked' });
  });

  it('resolves a token that was never issued to a missing document', async () => {
    const snapshot = await assertSucceeds(
      getDoc(doc(tokens(signedOut()), 'NEVERISSUEDNEVERISSUED00')),
    );

    expect(snapshot.exists()).toBe(false);
  });

  /**
   * The enumeration defence, and the acceptance criterion of issue #1086.
   * `get` is allowed and `list` is not, so a token can be read by whoever holds
   * the printed code and the set of them cannot be walked - not by a guest, not
   * by the restaurant, not by an operator.
   */
  it('refuses listing the collection to everyone', async () => {
    await assertFails(getDocs(tokens(signedOut())));
    await assertFails(getDocs(tokens(asConsumer())));
    await assertFails(getDocs(tokens(asOwner())));
    await assertFails(getDocs(tokens(asOperator())));
  });

  it('refuses a filtered query as firmly as an unfiltered one', async () => {
    await assertFails(
      getDocs(
        query(tokens(asOwner()), where('restaurantId', '==', OWNED_RESTAURANT)),
      ),
    );
  });

  /**
   * Never client-writable, by anyone, including the restaurant that owns the
   * table. A token is created by the backend or not at all.
   */
  it('refuses every client write, including the restaurant owner', async () => {
    const forged = {
      restaurantId: OWNED_RESTAURANT,
      roomId: OWNED_ROOM,
      tableId: TOKENED_TABLE,
      tableLabel: '14',
      tableEnabled: true,
      status: 'active',
      issuedAt: '2026-09-11T09:00:00.000Z',
      issuedAtTimestamp: 1789117200000,
    };

    await assertFails(setDoc(doc(tokens(signedOut()), 'FORGED'), forged));
    await assertFails(setDoc(doc(tokens(asConsumer()), 'FORGED'), forged));
    await assertFails(setDoc(doc(tokens(asOwner()), 'FORGED'), forged));
    await assertFails(setDoc(doc(tokens(asOperator()), 'FORGED'), forged));
  });

  it('refuses reviving a revoked token and deleting an active one', async () => {
    await assertFails(
      updateDoc(doc(tokens(asOwner()), REVOKED_TOKEN), { status: 'active' }),
    );
    await assertFails(deleteDoc(doc(tokens(asOwner()), ACTIVE_TOKEN)));
  });
});

describe('bites', () => {
  it('lets an account create its own Bite', async () => {
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'bites', 'new-bite'), {
        userId: CONSUMER,
        name: 'Pho',
      }),
    );
  });

  it('refuses creating a Bite for another account', async () => {
    await assertFails(
      setDoc(doc(asStranger(), 'bites', 'forged-bite'), {
        userId: CONSUMER,
        name: 'Not mine',
      }),
    );
  });

  it('lets an account edit and delete its own Bite', async () => {
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), { price: 12 }),
    );
    await assertSucceeds(
      deleteDoc(doc(asConsumer(), 'bites', 'consumer-bite')),
    );
  });

  it("refuses editing and deleting another account's Bite", async () => {
    await assertFails(
      updateDoc(doc(asStranger(), 'bites', 'consumer-bite'), { price: 1 }),
    );
    await assertFails(deleteDoc(doc(asStranger(), 'bites', 'consumer-bite')));
  });

  /**
   * GitHub issue #2216. An owner links a guest's Bite to a dish only through
   * `linkBiteToMenuItem`, which checks the dish is on their menu and that the
   * guest did not link it. The rules were deliberately left closed to owners,
   * so a direct write of the link is refused even on a Bite about their own
   * restaurant.
   */
  it("refuses an owner writing a menu link on a guest's Bite directly", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'bites', 'guest-bite-at-owned'), {
        userId: CONSUMER,
        name: 'Carbonara',
        restaurantId: OWNED_RESTAURANT,
      });
    });

    await assertFails(
      updateDoc(doc(asOwner(), 'bites', 'guest-bite-at-owned'), {
        menuItemId: 'item-1',
        menuItemLinkedBy: 'owner',
      }),
    );
    await assertFails(
      updateDoc(doc(asOwner(), 'bites', 'guest-bite-at-owned'), {
        menuLinkDismissed: true,
      }),
    );
  });

  /** Tagged users, GitHub issue #1916. */
  const taggedUsers = (count: number): string[] =>
    Array.from({ length: count }, (_, index) => `friend-${index}`);

  it('lets an account save a Bite with up to ten tagged users', async () => {
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'bites', 'tagged-bite'), {
        userId: CONSUMER,
        name: 'Hot pot',
        taggedUserIds: taggedUsers(10),
      }),
    );
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        taggedUserIds: [STRANGER],
      }),
    );
  });

  it('refuses a Bite with eleven tagged users', async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'bites', 'crowded-bite'), {
        userId: CONSUMER,
        name: 'Hot pot',
        taggedUserIds: taggedUsers(11),
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        taggedUserIds: taggedUsers(11),
      }),
    );
  });

  it('refuses a Bite that tags its own creator', async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'bites', 'self-tagged-bite'), {
        userId: CONSUMER,
        name: 'Hot pot',
        taggedUserIds: [CONSUMER],
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        taggedUserIds: [STRANGER, CONSUMER],
      }),
    );
  });

  it('refuses tagged users that are not a list', async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'bites', 'odd-bite'), {
        userId: CONSUMER,
        name: 'Hot pot',
        taggedUserIds: STRANGER,
      }),
    );
  });

  /** The creator's dietary labels, GitHub issue #2195. */
  it('lets the creator set and clear dietary labels from the vocabulary', async () => {
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'bites', 'labelled-bite'), {
        userId: CONSUMER,
        name: 'Falafel',
        dietaryLabels: ['vegan', 'gluten-free'],
      }),
    );
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        dietaryLabels: ['halal'],
      }),
    );
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        dietaryLabels: [],
      }),
    );
  });

  it('refuses a dietary label outside the vocabulary, or labels that are not a list', async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'bites', 'keto-bite'), {
        userId: CONSUMER,
        name: 'Falafel',
        dietaryLabels: ['vegan', 'keto'],
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        dietaryLabels: 'vegan',
      }),
    );
  });

  it("refuses another account writing a Bite's dietary labels", async () => {
    await assertFails(
      updateDoc(doc(asOwner(), 'bites', 'consumer-bite'), {
        dietaryLabels: ['vegan'],
      }),
    );
  });

  /**
   * The labels diners' disputes marked are the removal trigger's alone
   * (GitHub issue #2414): the creator removes a label, never its mark.
   */
  it("refuses the creator setting or changing a Bite's disputed labels", async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'bites', 'marked-bite'), {
        userId: CONSUMER,
        name: 'Falafel',
        dietaryLabels: ['vegan'],
        disputedDietaryLabels: [],
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        disputedDietaryLabels: ['vegan'],
      }),
    );
  });

  it('lets the creator edit a Bite whose disputed labels they send back unchanged', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'bites', 'consumer-bite'), {
        dietaryLabels: ['vegan', 'halal'],
        disputedDietaryLabels: ['vegan'],
      });
    });

    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        dietaryLabels: ['halal'],
        disputedDietaryLabels: ['vegan'],
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'bites', 'consumer-bite'), {
        disputedDietaryLabels: [],
      }),
    );
  });

  /**
   * The photo is published only by `setBiteImagePathOnUpload`, after the image
   * check (GitHub issue #2139). The client keeps the two statuses its upload
   * owns.
   */
  describe('the published photo', () => {
    const photoBite = (): ReturnType<typeof doc> =>
      doc(asConsumer(), 'bites', 'consumer-bite');

    it('lets the creator start a Bite whose photo is on its way', async () => {
      await assertSucceeds(
        setDoc(doc(asConsumer(), 'bites', 'pending-bite'), {
          userId: CONSUMER,
          name: 'Pho',
          imageStatus: 'pending',
        }),
      );
    });

    /**
     * The store app 1.2.0 sends its whole form, `imagePath: ''` included
     * (GitHub issue #2236).
     */
    it('lets the creator start a Bite that carries an empty photo URL', async () => {
      await assertSucceeds(
        setDoc(doc(asConsumer(), 'bites', 'empty-url-bite'), {
          userId: CONSUMER,
          name: 'Pho',
          imagePath: '',
          imageStatus: 'pending',
        }),
      );
    });

    it('refuses a new Bite that carries its own photo', async () => {
      for (const [id, fields] of [
        ['url-bite', { imagePath: 'https://example.com/photo.jpg' }],
        ['uploaded-bite', { imageStatus: 'uploaded' }],
        ['refused-bite', { imageStatus: 'refused' }],
        ['category-bite', { imageRefusalCategory: 'violence' }],
        ['base64-bite', { image: 'data:image/jpeg;base64,AAAA' }],
        ['check-bite', { imageCheckPath: 'images/bites/other/photo.jpg' }],
        ['next-check-bite', { imageCheckNextAt: 0 }],
      ] as const) {
        await assertFails(
          setDoc(doc(asConsumer(), 'bites', id), {
            userId: CONSUMER,
            name: 'Pho',
            ...fields,
          }),
        );
      }
    });

    it('lets the creator mark its own upload pending or failed', async () => {
      await assertSucceeds(updateDoc(photoBite(), { imageStatus: 'pending' }));
      await assertSucceeds(updateDoc(photoBite(), { imageStatus: 'failed' }));
    });

    it('refuses a client write that publishes or changes the photo', async () => {
      await assertFails(
        updateDoc(photoBite(), { imagePath: 'https://example.com/photo.jpg' }),
      );
      await assertFails(updateDoc(photoBite(), { imageStatus: 'uploaded' }));
      await assertFails(updateDoc(photoBite(), { imageStatus: 'refused' }));
      await assertFails(
        updateDoc(photoBite(), { imageRefusalCategory: 'violence' }),
      );
      await assertFails(
        updateDoc(photoBite(), { image: 'data:image/jpeg;base64,AAAA' }),
      );
    });

    describe('while its photo waits for a check that could not run (issue #2142)', () => {
      beforeEach(async () => {
        await testEnv.withSecurityRulesDisabled(async (context) => {
          await updateDoc(doc(context.firestore(), 'bites', 'consumer-bite'), {
            imageStatus: 'pending',
            imageCheckAttempts: 2,
            imageCheckNextAt: 1_000,
            imageCheckPath: 'images/bites/consumer-bite/photo.jpg',
          });
        });
      });

      it('refuses the creator moving, ending or redirecting the wait', async () => {
        for (const fields of [
          { imageCheckPath: 'images/bites/other-bite/photo.jpg' },
          { imageCheckNextAt: 0 },
          { imageCheckAttempts: 1 },
          { imageCheckNextAt: deleteField() },
        ]) {
          await assertFails(updateDoc(photoBite(), fields));
        }
      });

      it('lets the creator edit the Bite and give up on the upload', async () => {
        await assertSucceeds(updateDoc(photoBite(), { price: 12 }));
        await assertSucceeds(updateDoc(photoBite(), { imageStatus: 'failed' }));
      });
    });

    it('lets an edit send the published photo back unchanged', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await updateDoc(doc(context.firestore(), 'bites', 'consumer-bite'), {
          imagePath: 'https://example.com/photo.jpg',
          imageStatus: 'uploaded',
        });
      });

      await assertSucceeds(
        updateDoc(photoBite(), {
          price: 12,
          imagePath: 'https://example.com/photo.jpg',
          imageStatus: 'uploaded',
        }),
      );
      await assertFails(
        updateDoc(photoBite(), { imagePath: 'https://example.com/other.jpg' }),
      );
    });

    it('lets the image migration rewrite a photo as an operator', async () => {
      await assertSucceeds(
        updateDoc(doc(asOperator(), 'bites', 'consumer-bite'), {
          imagePath: 'https://example.com/migrated.jpg',
          imageStatus: 'uploaded',
        }),
      );
    });
  });

  /** The admin app's Bite migrations rewrite Bites belonging to every account. */
  it('lets an operator edit any Bite', async () => {
    await assertSucceeds(
      updateDoc(doc(asOperator(), 'bites', 'consumer-bite'), {
        geohash: 'u281z',
      }),
    );
  });

  it('lets an account react under its own uid only', async () => {
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'bites', 'consumer-bite', 'likes', CONSUMER), {
        userId: CONSUMER,
        likeType: 'drooling',
        biteId: 'consumer-bite',
      }),
    );
    await assertFails(
      setDoc(doc(asConsumer(), 'bites', 'consumer-bite', 'likes', STRANGER), {
        userId: STRANGER,
        likeType: 'drooling',
        biteId: 'consumer-bite',
      }),
    );
  });

  it("refuses deleting another account's reaction", async () => {
    await assertFails(
      deleteDoc(doc(asConsumer(), 'bites', 'consumer-bite', 'likes', STRANGER)),
    );
  });

  /**
   * The photo's position, kept for the author alone (GitHub issue #1290). The
   * Bite is readable by every member, so this is the one place under it where
   * a deny on read is the whole point.
   */
  describe("the author's private document", () => {
    const authorPrivate = (
      db: Firestore,
      biteId: string,
      authorId: string,
    ): DocumentReference<DocumentData> =>
      doc(db, 'bites', biteId, 'authorPrivate', authorId);

    const photoPosition = { latitude: 36.74, longitude: -5.16 };

    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
          authorPrivate(context.firestore(), 'consumer-bite', CONSUMER),
          { userId: CONSUMER, photoPosition },
        );
      });
    });

    it('lets the author write and read it back', async () => {
      await assertSucceeds(
        setDoc(authorPrivate(asConsumer(), 'consumer-bite', CONSUMER), {
          userId: CONSUMER,
          photoPosition: { latitude: 47.0, longitude: 7.4 },
        }),
      );
      await assertSucceeds(
        getDoc(authorPrivate(asConsumer(), 'consumer-bite', CONSUMER)),
      );
      await assertSucceeds(
        deleteDoc(authorPrivate(asConsumer(), 'consumer-bite', CONSUMER)),
      );
    });

    it('refuses every other member reading it', async () => {
      await assertFails(
        getDoc(authorPrivate(asStranger(), 'consumer-bite', CONSUMER)),
      );
      await assertFails(
        getDocs(
          query(
            collectionGroup(asStranger(), 'authorPrivate'),
            where('userId', '==', CONSUMER),
          ),
        ),
      );
    });

    it('refuses deleting the author document of somebody else', async () => {
      await assertFails(
        deleteDoc(authorPrivate(asStranger(), 'consumer-bite', CONSUMER)),
      );
    });

    it('refuses a document under a Bite the writer does not own', async () => {
      await assertFails(
        setDoc(authorPrivate(asStranger(), 'consumer-bite', STRANGER), {
          userId: STRANGER,
          photoPosition,
        }),
      );
    });

    it('refuses a document naming another account', async () => {
      await assertFails(
        setDoc(authorPrivate(asConsumer(), 'consumer-bite', CONSUMER), {
          userId: STRANGER,
          photoPosition,
        }),
      );
    });

    it('refuses fields beyond the photo position', async () => {
      await assertFails(
        setDoc(authorPrivate(asConsumer(), 'consumer-bite', CONSUMER), {
          userId: CONSUMER,
          photoPosition,
          devicePosition: { latitude: 47.0, longitude: 7.4 },
        }),
      );
    });
  });
});

describe('reviews', () => {
  // Issue #1610: reviews are written by `saveReview` and `editReview`, which
  // check the text first, so no client writes one.
  it('refuses a client writing a review, even as itself', async () => {
    await assertFails(
      addDoc(collection(asConsumer(), 'reviews'), {
        authorId: CONSUMER,
        author: 'Consumer',
        biteId: 'consumer-bite',
        review: 'Delicious',
      }),
    );
  });

  it('refuses writing a review in another account name', async () => {
    await assertFails(
      addDoc(collection(asStranger(), 'reviews'), {
        authorId: CONSUMER,
        author: 'Consumer',
        biteId: 'consumer-bite',
        review: 'Not mine',
      }),
    );
  });

  it("refuses editing another account's review", async () => {
    await assertFails(
      updateDoc(doc(asStranger(), 'reviews', 'consumer-review'), {
        review: 'Rewritten',
      }),
    );
  });

  it('refuses an author editing the text of their own review directly', async () => {
    await assertFails(
      updateDoc(doc(asConsumer(), 'reviews', 'consumer-review'), {
        review: 'Good, but the broth was cold',
        updatedAt: '2026-11-18T12:00:00.000Z',
        updatedAtTimestamp: 1795521600000,
      }),
    );
  });

  it('still lets an operator update a review', async () => {
    await assertSucceeds(
      updateDoc(doc(asOperator(), 'reviews', 'consumer-review'), {
        review: 'Moderated',
      }),
    );
  });

  // Issue #2116: an author deletes through `deleteReview`, which is the only
  // place that can see whether somebody answered the review.
  it('refuses an author deleting their own review directly', async () => {
    await assertFails(
      deleteDoc(doc(asConsumer(), 'reviews', 'consumer-review')),
    );
  });

  it('still lets an operator delete a review', async () => {
    await assertSucceeds(
      deleteDoc(doc(asOperator(), 'reviews', 'consumer-review')),
    );
  });
});

describe('bucket lists', () => {
  it('lets an account keep its own bucket list', async () => {
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'bucketlists', 'consumer-list'), {
        biteIds: ['consumer-bite'],
      }),
    );
  });

  it("refuses writing another account's bucket list", async () => {
    await assertFails(
      updateDoc(doc(asStranger(), 'bucketlists', 'consumer-list'), {
        biteIds: [],
      }),
    );
  });

  describe('spots (issue #2500)', () => {
    const spot = {
      placeId: 'place-1',
      name: 'Khao Soi Mae Manee',
      address: 'Chang Phueak, Chiang Mai',
      position: { latitude: 18.81, longitude: 98.98 },
      addedAt: '2026-12-14T10:00:00.000Z',
      addedAtTimestamp: 1797242400000,
    };

    it('lets the owner add and remove spots', async () => {
      const list = doc(asConsumer(), 'bucketlists', 'consumer-list');

      await assertSucceeds(updateDoc(list, { spots: [spot] }));
      await assertSucceeds(updateDoc(list, { spots: [] }));
    });

    it('lets an account create a list that holds spots', async () => {
      await assertSucceeds(
        addDoc(collection(asConsumer(), 'bucketlists'), {
          userId: CONSUMER,
          name: 'Chiang Mai',
          biteIds: [],
          spots: [spot],
        }),
      );
    });

    it("refuses spots on another account's list", async () => {
      await assertFails(
        updateDoc(doc(asStranger(), 'bucketlists', 'consumer-list'), {
          spots: [spot],
        }),
      );
    });

    it('refuses spots that are not a list, or too many', async () => {
      const list = doc(asConsumer(), 'bucketlists', 'consumer-list');

      await assertFails(updateDoc(list, { spots: spot }));
      await assertFails(
        updateDoc(list, { spots: Array.from({ length: 301 }, () => spot) }),
      );
    });
  });
});

describe('trips (issue #2352)', () => {
  const tripDoc = (db: Firestore): DocumentReference =>
    doc(db, 'trips', 'consumer-trip');

  it('lets an account create, read, edit and delete its own trip', async () => {
    await assertSucceeds(
      addDoc(collection(asConsumer(), 'trips'), {
        userId: CONSUMER,
        title: 'Japan',
        startDate: '2027-03-01',
        createdAt: '2026-11-28T12:00:00.000Z',
        createdAtTimestamp: 1795867200000,
      }),
    );
    await assertSucceeds(getDoc(tripDoc(asConsumer())));
    await assertSucceeds(
      getDocs(
        query(
          collection(asConsumer(), 'trips'),
          where('userId', '==', CONSUMER),
        ),
      ),
    );
    await assertSucceeds(
      setDoc(tripDoc(asConsumer()), {
        userId: CONSUMER,
        title: 'Thailand',
        startDate: '2026-12-02',
      }),
    );
    await assertSucceeds(deleteDoc(tripDoc(asConsumer())));
  });

  it('keeps another account out of a trip, operators included', async () => {
    for (const db of [asStranger(), asOperator()]) {
      await assertFails(getDoc(tripDoc(db)));
      await assertFails(updateDoc(tripDoc(db), { title: 'Mine now' }));
      await assertFails(deleteDoc(tripDoc(db)));
    }
    await assertFails(getDoc(tripDoc(signedOut())));
    await assertFails(getDoc(tripDoc(asTableGuest())));
  });

  it("refuses listing trips that are not filtered to the caller's own", async () => {
    await assertFails(getDocs(collection(asStranger(), 'trips')));
    await assertFails(
      getDocs(
        query(
          collection(asStranger(), 'trips'),
          where('userId', '==', CONSUMER),
        ),
      ),
    );
  });

  it('refuses creating a trip for another account', async () => {
    await assertFails(
      addDoc(collection(asStranger(), 'trips'), {
        userId: CONSUMER,
        title: 'Planted',
        startDate: '2026-12-01',
      }),
    );
  });

  it('refuses handing a trip to another account', async () => {
    await assertFails(updateDoc(tripDoc(asConsumer()), { userId: STRANGER }));
  });

  it.each([
    ['an empty title', { title: '' }],
    ['a title over 100 characters', { title: 'x'.repeat(101) }],
    ['a malformed start date', { startDate: '1 Dec 2026' }],
    ['a malformed end date', { endDate: '2027-1-15' }],
    ['an end date before the start date', { endDate: '2026-11-30' }],
    ['an unknown field', { biteIds: ['consumer-bite'] }],
  ])('refuses a trip with %s', async (_, change) => {
    await assertFails(
      setDoc(tripDoc(asConsumer()), {
        userId: CONSUMER,
        title: 'Southeast Asia',
        startDate: '2026-12-01',
        ...change,
      }),
    );
  });

  describe('the plan, a Bucket List (issue #2500)', () => {
    it('lets the owner link and unlink their own Bucket List', async () => {
      await assertSucceeds(
        updateDoc(tripDoc(asConsumer()), { bucketlistId: 'consumer-list' }),
      );
      await assertSucceeds(
        updateDoc(tripDoc(asConsumer()), { bucketlistId: deleteField() }),
      );
    });

    it('lets a trip be created with its plan', async () => {
      await assertSucceeds(
        addDoc(collection(asConsumer(), 'trips'), {
          userId: CONSUMER,
          title: 'Bukhara',
          startDate: '2027-04-01',
          bucketlistId: 'consumer-list',
        }),
      );
    });

    it("refuses linking another account's Bucket List, or one that does not exist", async () => {
      await assertFails(
        updateDoc(tripDoc(asConsumer()), { bucketlistId: 'stranger-list' }),
      );
      await assertFails(
        updateDoc(tripDoc(asConsumer()), { bucketlistId: 'no-such-list' }),
      );
      await assertFails(
        addDoc(collection(asConsumer(), 'trips'), {
          userId: CONSUMER,
          title: 'Lisbon',
          startDate: '2027-04-01',
          bucketlistId: 'stranger-list',
        }),
      );
    });

    it('refuses a malformed link', async () => {
      await assertFails(updateDoc(tripDoc(asConsumer()), { bucketlistId: '' }));
      await assertFails(updateDoc(tripDoc(asConsumer()), { bucketlistId: 7 }));
    });

    it('keeps a trip editable after its linked list was deleted', async () => {
      await assertSucceeds(
        updateDoc(tripDoc(asConsumer()), { bucketlistId: 'consumer-list' }),
      );
      await assertSucceeds(
        deleteDoc(doc(asConsumer(), 'bucketlists', 'consumer-list')),
      );
      await assertSucceeds(
        updateDoc(tripDoc(asConsumer()), { title: 'Southeast Asia 2026/2027' }),
      );
    });

    it("refuses another account changing the trip's plan", async () => {
      await assertFails(
        updateDoc(tripDoc(asStranger()), { bucketlistId: 'stranger-list' }),
      );
    });
  });

  it('accepts a one-day trip and an ongoing one', async () => {
    await assertSucceeds(
      updateDoc(tripDoc(asConsumer()), { endDate: '2026-12-01' }),
    );
    await assertSucceeds(
      updateDoc(tripDoc(asConsumer()), { endDate: deleteField() }),
    );
  });
});

describe('blog posts (issue #2400)', () => {
  const postDoc = (db: Firestore): DocumentReference =>
    doc(db, 'blogPosts', 'consumer-post');

  const newPost = (
    over: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    ownerId: CONSUMER,
    tripId: 'consumer-trip',
    title: 'Hanoi street food',
    blocks: [],
    createdAtTimestamp: 1795867200000,
    updatedAtTimestamp: 1795867200000,
    ...over,
  });

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();

      await setDoc(doc(db, 'blogPosts', 'consumer-post'), {
        ...newPost(),
        slug: 'hanoi-street-food',
        publishedAtTimestamp: 1795867300000,
      });
      await setDoc(doc(db, 'trips', 'stranger-trip'), {
        userId: STRANGER,
        title: 'Peru',
        startDate: '2026-12-01',
      });
      await setDoc(doc(db, 'publishedBlogPosts', 'hanoi-street-food'), {
        status: 'published',
        slug: 'hanoi-street-food',
        postId: 'consumer-post',
        ownerId: CONSUMER,
        title: 'Hanoi street food',
      });
      await setDoc(doc(db, 'publishedBlogPosts', 'taken-down'), {
        status: 'unpublished',
        slug: 'taken-down',
        postId: 'old-post',
        ownerId: CONSUMER,
      });
    });
  });

  it('lets a creator start a post about its own trip', async () => {
    await assertSucceeds(
      addDoc(collection(asCreator(), 'blogPosts'), newPost()),
    );
  });

  it('refuses a post from an account without the creator role', async () => {
    await assertFails(addDoc(collection(asConsumer(), 'blogPosts'), newPost()));
  });

  it("refuses a post about another account's trip, or a missing one", async () => {
    await assertFails(
      addDoc(
        collection(asCreator(), 'blogPosts'),
        newPost({ tripId: 'stranger-trip' }),
      ),
    );
    await assertFails(
      addDoc(
        collection(asCreator(), 'blogPosts'),
        newPost({ tripId: 'no-such-trip' }),
      ),
    );
  });

  it('refuses a post for another account', async () => {
    await assertFails(
      addDoc(
        collection(asCreator(), 'blogPosts'),
        newPost({ ownerId: STRANGER }),
      ),
    );
  });

  it.each([
    ['a slug', { slug: 'mine' }],
    ['a publish time', { publishedAtTimestamp: 1 }],
    ['an empty title', { title: '' }],
    ['a title over 120 characters', { title: 'x'.repeat(121) }],
    ['blocks that are not a list', { blocks: 'html' }],
    [
      'more than 100 blocks',
      { blocks: Array.from({ length: 101 }, () => ({})) },
    ],
    ['an unknown field', { html: '<script>' }],
  ])('refuses starting a post with %s', async (_, change) => {
    await assertFails(
      addDoc(collection(asCreator(), 'blogPosts'), newPost(change)),
    );
  });

  it('lets the owner read, edit and delete its post, role or not', async () => {
    await assertSucceeds(getDoc(postDoc(asConsumer())));
    await assertSucceeds(
      getDocs(
        query(
          collection(asConsumer(), 'blogPosts'),
          where('ownerId', '==', CONSUMER),
        ),
      ),
    );
    await assertSucceeds(
      updateDoc(postDoc(asConsumer()), {
        title: 'Hanoi, again',
        blocks: [{ id: 'h1', type: 'heading', text: 'Day 1' }],
        updatedAtTimestamp: 1795867400000,
      }),
    );
    await assertSucceeds(deleteDoc(postDoc(asConsumer())));
  });

  it.each([
    ['its slug', { slug: 'better' }],
    ['its publish time', { publishedAtTimestamp: 1 }],
    ['its version', { publishedVersionTimestamp: 1 }],
    ['the Operator mark (#2398)', { unpublishedByOperatorAtTimestamp: 1 }],
    ['its trip', { tripId: 'stranger-trip' }],
    ['its owner', { ownerId: STRANGER }],
  ])('refuses the owner changing %s', async (_, change) => {
    await assertFails(updateDoc(postDoc(asCreator()), change));
  });

  it('keeps every other account out of a draft, operators included', async () => {
    for (const db of [asStranger(), asOperator()]) {
      await assertFails(getDoc(postDoc(db)));
      await assertFails(updateDoc(postDoc(db), { title: 'Mine now' }));
      await assertFails(deleteDoc(postDoc(db)));
    }
    await assertFails(getDoc(postDoc(signedOut())));
    await assertFails(getDoc(postDoc(asTableGuest())));
    await assertFails(getDocs(collection(asStranger(), 'blogPosts')));
  });

  it('lets anyone read a live public copy, and nobody a tombstone', async () => {
    for (const db of [signedOut(), asStranger(), asConsumer()]) {
      await assertSucceeds(
        getDoc(doc(db, 'publishedBlogPosts', 'hanoi-street-food')),
      );
      await assertFails(getDoc(doc(db, 'publishedBlogPosts', 'taken-down')));
    }
  });

  // The Admin App's Blog posts page lists the live copies this way (#2398).
  it('lets an Operator list the live copies, and nobody list the tombstones', async () => {
    const copies = collection(asOperator(), 'publishedBlogPosts');

    await assertSucceeds(
      getDocs(query(copies, where('status', '==', 'published'))),
    );
    await assertFails(getDocs(copies));
  });

  it('refuses every client write to a public copy, the owner and operators included', async () => {
    for (const db of [asCreator(), asOperator()]) {
      await assertFails(
        updateDoc(doc(db, 'publishedBlogPosts', 'hanoi-street-food'), {
          title: 'Edited live',
        }),
      );
      await assertFails(
        setDoc(doc(db, 'publishedBlogPosts', 'new-slug'), {
          status: 'published',
          postId: 'consumer-post',
          ownerId: CONSUMER,
        }),
      );
      await assertFails(
        deleteDoc(doc(db, 'publishedBlogPosts', 'hanoi-street-food')),
      );
    }
  });
});

describe('bite trails', () => {
  it('lets a creator create its own trail, and edit it', async () => {
    await assertSucceeds(
      addDoc(collection(asCreator(), 'biteTrails'), {
        ownerId: CONSUMER,
        name: 'New Trail',
        biteIds: [],
      }),
    );
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'biteTrails', 'consumer-trail'), {
        price: 5,
      }),
    );
  });

  describe('the creator role (issue #2328)', () => {
    const newTrail = (ownerId = CONSUMER): Record<string, unknown> => ({
      ownerId,
      name: 'New Trail',
      biteIds: [],
    });

    it('refuses a trail to an account that is not a creator', async () => {
      await assertFails(
        addDoc(collection(asConsumer(), 'biteTrails'), newTrail()),
      );
    });

    it('refuses a trail to a restaurant owner and to an operator', async () => {
      await assertFails(
        addDoc(collection(asOwner(), 'biteTrails'), newTrail(OWNER)),
      );
      await assertFails(
        addDoc(collection(asOperator(), 'biteTrails'), newTrail(OPERATOR)),
      );
    });

    it('refuses a creator a trail owned by someone else', async () => {
      await assertFails(
        addDoc(collection(asCreator(), 'biteTrails'), newTrail(STRANGER)),
      );
    });

    // Creation is all the role gates: a trail made before the role existed
    // stays its owner's to read, edit and delete.
    it('leaves a trail its owner made before the role to its owner', async () => {
      await assertSucceeds(
        getDoc(doc(asStranger(), 'biteTrails', 'consumer-trail')),
      );
      await assertSucceeds(
        updateDoc(doc(asConsumer(), 'biteTrails', 'consumer-trail'), {
          name: 'Still mine',
        }),
      );
    });
  });

  describe('the published photo (issue #2141)', () => {
    it('lets the owner start a trail whose photo is on its way', async () => {
      await assertSucceeds(
        setDoc(doc(asCreator(), 'biteTrails', 'pending-trail'), {
          ownerId: CONSUMER,
          name: 'Pending Trail',
          biteIds: [],
          imageStatus: 'pending',
        }),
      );
    });

    it('refuses a new trail that carries its own photo', async () => {
      for (const [id, fields] of [
        ['url-trail', { imagePath: 'https://example.com/photo.jpg' }],
        ['empty-url-trail', { imagePath: '' }],
        ['uploaded-trail', { imageStatus: 'uploaded' }],
        ['refused-trail', { imageStatus: 'refused' }],
        ['category-trail', { imageRefusalCategory: 'violence' }],
        ['base64-trail', { image: 'data:image/jpeg;base64,AAAA' }],
        ['check-trail', { imageCheckPath: 'images/biteTrails/x/photo.jpg' }],
      ] as const) {
        await assertFails(
          setDoc(doc(asCreator(), 'biteTrails', id), {
            ownerId: CONSUMER,
            name: 'Trail',
            biteIds: [],
            ...fields,
          }),
        );
      }
    });

    it('lets the owner mark the upload failed', async () => {
      await assertSucceeds(
        updateDoc(doc(asConsumer(), 'biteTrails', 'consumer-trail'), {
          imageStatus: 'failed',
        }),
      );
    });

    it('refuses the owner publishing a photo on its trail', async () => {
      for (const fields of [
        { imagePath: 'https://example.com/photo.jpg' },
        { imageStatus: 'uploaded' },
        { imageStatus: 'refused' },
        { imageRefusalCategory: 'violence' },
        { image: 'data:image/jpeg;base64,AAAA' },
        { imageCheckPath: 'images/biteTrails/other/photo.jpg' },
        { imageCheckNextAt: 0 },
      ]) {
        await assertFails(
          updateDoc(doc(asConsumer(), 'biteTrails', 'consumer-trail'), fields),
        );
      }
    });

    it('lets an operator write the photo', async () => {
      await assertSucceeds(
        updateDoc(doc(asOperator(), 'biteTrails', 'consumer-trail'), {
          imagePath: 'https://example.com/photo.jpg',
          imageStatus: 'uploaded',
        }),
      );
    });
  });

  it('lets the owner save an edit of every field, with a photo on its way (issue #2372)', async () => {
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'biteTrails', 'consumer-trail'), {
        name: 'Renamed Trail',
        description: 'Pretzels first',
        location: 'Munich',
        biteIds: ['bite-b', 'bite-a'],
        price: 5,
        currency: 'CHF',
        imageStatus: 'pending',
        updatedAt: new Date().toISOString(),
        updatedAtTimestamp: Date.now(),
      }),
    );
  });

  it("refuses editing another account's trail", async () => {
    await assertFails(
      updateDoc(doc(asStranger(), 'biteTrails', 'consumer-trail'), {
        price: 0,
      }),
    );
  });

  describe('deleting a trail (issue #2373)', () => {
    it("refuses deleting another account's trail", async () => {
      await assertFails(
        deleteDoc(doc(asStranger(), 'biteTrails', 'consumer-trail')),
      );
    });

    it('lets the owner delete its own trail', async () => {
      await assertSucceeds(
        deleteDoc(doc(asConsumer(), 'biteTrails', 'consumer-trail')),
      );
    });

    it('lets an operator delete any trail', async () => {
      await assertSucceeds(
        deleteDoc(doc(asOperator(), 'biteTrails', 'consumer-trail')),
      );
    });

    // What the trail leaves behind is the trigger's to remove: a client may
    // not delete a purchase record, which is why
    // `deleteBiteTrailRemainsOnBiteTrailDelete` exists.
    it("refuses the owner deleting a trail's purchase records", async () => {
      const sale = await addDoc(
        collection(asStranger(), 'biteTrails', 'consumer-trail', 'sells'),
        { userId: STRANGER, soldAt: new Date().toISOString() },
      );

      await assertFails(
        deleteDoc(
          doc(asConsumer(), 'biteTrails', 'consumer-trail', 'sells', sale.id),
        ),
      );
    });
  });

  it('lets a buyer record its own purchase and no one else’s', async () => {
    await assertSucceeds(
      addDoc(
        collection(asStranger(), 'biteTrails', 'consumer-trail', 'sells'),
        {
          userId: STRANGER,
          soldAt: new Date().toISOString(),
        },
      ),
    );
    await assertFails(
      addDoc(
        collection(asStranger(), 'biteTrails', 'consumer-trail', 'sells'),
        {
          userId: CONSUMER,
          soldAt: new Date().toISOString(),
        },
      ),
    );
  });

  it('lets an account rate a trail under its own uid only', async () => {
    await assertSucceeds(
      setDoc(
        doc(asStranger(), 'biteTrails', 'consumer-trail', 'ratings', STRANGER),
        { rating: 4 },
      ),
    );
    await assertFails(
      setDoc(
        doc(asStranger(), 'biteTrails', 'consumer-trail', 'ratings', CONSUMER),
        { rating: 1 },
      ),
    );
  });
});

describe('users', () => {
  it('lets an account edit the parts of its own profile that are not text', async () => {
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), {
        public: true,
        photoUrl: '',
      }),
    );
  });

  /**
   * Only `setUserPhotoUrlOnUpload` publishes a profile photo, once the image
   * check passed it (GitHub issue #2140). The device writes the statuses its
   * upload owns, and nothing else of the photo.
   */
  describe('the published profile photo (issue #2140)', () => {
    it.each([
      ['photoUrl', { photoUrl: 'https://example.com/me.jpg' }],
      ['photoUrl removed', { photoUrl: deleteField() }],
      ['photoStatus uploaded', { photoStatus: 'uploaded' }],
      ['photoStatus refused', { photoStatus: 'refused' }],
      ['photoRefusalCategory', { photoRefusalCategory: 'hate' }],
      [
        'imageCheckPath',
        { imageCheckPath: 'images/users/someone-else/photo.jpg' },
      ],
      ['imageCheckNextAt', { imageCheckNextAt: 0 }],
      ['imageCheckAttempts', { imageCheckAttempts: 7 }],
    ])(
      'refuses a client writing %s',
      async (_field, change: Record<string, unknown>) => {
        await assertFails(
          updateDoc(doc(asConsumer(), 'users', CONSUMER), change),
        );
      },
    );

    it.each(['pending', 'failed'])(
      'lets the device write the %s status of its upload',
      async (photoStatus) => {
        await assertSucceeds(
          updateDoc(doc(asConsumer(), 'users', CONSUMER), {
            photoStatus,
            photoUploadStartedAtTimestamp: 1,
          }),
        );
      },
    );

    it('lets the device start a new upload after a refusal, keeping the refusal fields it may not touch', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await updateDoc(doc(context.firestore(), 'users', CONSUMER), {
          photoUrl: 'https://example.com/previous.jpg',
          photoStatus: 'refused',
          photoRefusalCategory: 'hate',
        });
      });

      await assertSucceeds(
        updateDoc(doc(asConsumer(), 'users', CONSUMER), {
          photoStatus: 'pending',
          photoUrl: 'https://example.com/previous.jpg',
        }),
      );
      await assertFails(
        updateDoc(doc(asConsumer(), 'users', CONSUMER), {
          photoRefusalCategory: deleteField(),
        }),
      );
    });

    it('refuses a first write that carries a photo', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await deleteDoc(doc(context.firestore(), 'users', CONSUMER));
      });

      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER), {
          userId: CONSUMER,
          email: 'consumer@test.com',
          photoUrl: 'https://lh3.googleusercontent.com/a/avatar',
        }),
      );
      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER), {
          userId: CONSUMER,
          email: 'consumer@test.com',
          photoStatus: 'uploaded',
        }),
      );
      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER), {
          userId: CONSUMER,
          email: 'consumer@test.com',
          imageCheckPath: 'images/users/someone-else/photo.jpg',
        }),
      );
      await assertSucceeds(
        setDoc(doc(asConsumer(), 'users', CONSUMER), {
          userId: CONSUMER,
          email: 'consumer@test.com',
          photoUrl: '',
        }),
      );
    });
  });

  it("refuses editing another account's profile", async () => {
    await assertFails(
      updateDoc(doc(asStranger(), 'users', CONSUMER), { about: 'Hacked' }),
    );
  });

  it('refuses granting itself a paid subscription tier', async () => {
    await assertFails(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), { subscriptionTier: 2 }),
    );
  });

  it('refuses inflating its own leaderboard count', async () => {
    await assertFails(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), { biteCount: 9999 }),
    );
  });

  it('refuses awarding itself a weekly top-3 badge (issue #2031)', async () => {
    await assertFails(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), {
        weeklyBadges: [{ board: 'thisWeek', place: 1, week: '2026-11-09' }],
      }),
    );
  });

  it('refuses setting its own weekly posting streak (issue #2146)', async () => {
    await assertFails(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), {
        postingStreak: { weeks: 52, lastPostingWeek: '2026-11-16' },
      }),
    );
  });

  it('refuses claiming or clearing its own first-Bite activation (issue #2382)', async () => {
    await assertFails(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), {
        activation: { backfilled: true },
      }),
    );
  });

  /**
   * The profile write paths send whole objects back. A backend-owned field
   * carried at the value it already has is not a change, and must not be
   * refused, or an ordinary profile edit would fail.
   */
  it('allows a profile edit that echoes the backend-owned values unchanged', async () => {
    await assertSucceeds(
      updateDoc(doc(asConsumer(), 'users', CONSUMER), {
        about: 'Hungry',
        displayName: 'Consumer',
        biteCount: 7,
        subscriptionTier: 0,
        followersCount: 2,
      }),
    );
  });

  /**
   * A read returns a whole document, so a private profile is refused to other
   * accounts outright rather than trimmed (issue #1863). Both seeded profiles
   * carry no `public` flag, which is what a new account is written with.
   */
  describe('a private profile (issue #1863)', () => {
    it("refuses a stranger's read of a private profile", async () => {
      await assertFails(getDoc(doc(asStranger(), 'users', CONSUMER)));
    });

    it('refuses a read of a profile that is explicitly private', async () => {
      await updateDoc(doc(asConsumer(), 'users', CONSUMER), { public: false });

      await assertFails(getDoc(doc(asStranger(), 'users', CONSUMER)));
    });

    it('lets the owner read their own private profile, by id and by query', async () => {
      await assertSucceeds(getDoc(doc(asConsumer(), 'users', CONSUMER)));
      await assertSucceeds(
        getDocs(
          query(
            collection(asConsumer(), 'users'),
            where('userId', '==', CONSUMER),
          ),
        ),
      );
    });

    it('lets every member read a public profile', async () => {
      await updateDoc(doc(asConsumer(), 'users', CONSUMER), { public: true });

      await assertSucceeds(getDoc(doc(asStranger(), 'users', CONSUMER)));
      await assertSucceeds(getDoc(doc(asOwner(), 'users', CONSUMER)));
    });

    it('stops the read with the write that makes the profile private, and allows it again with the one that makes it public', async () => {
      await updateDoc(doc(asConsumer(), 'users', CONSUMER), { public: true });
      await assertSucceeds(getDoc(doc(asStranger(), 'users', CONSUMER)));

      await updateDoc(doc(asConsumer(), 'users', CONSUMER), { public: false });
      await assertFails(getDoc(doc(asStranger(), 'users', CONSUMER)));

      await updateDoc(doc(asConsumer(), 'users', CONSUMER), { public: true });
      await assertSucceeds(getDoc(doc(asStranger(), 'users', CONSUMER)));
    });

    it('refuses a query that could return a private profile, and allows one that cannot', async () => {
      await assertFails(getDocs(collection(asStranger(), 'users')));
      await assertSucceeds(
        getDocs(
          query(collection(asStranger(), 'users'), where('public', '==', true)),
        ),
      );
    });
  });

  /**
   * Profile text reaches other accounts, so it is written by
   * `claimDisplayName` and `updateProfileText`, which check it first (issue
   * #1610). The pronoun cap of issue #1826 moved with it.
   */
  describe('profile text (issue #1610)', () => {
    it.each([
      ['displayName', { displayName: 'Renamed' }],
      ['fullName', { fullName: 'Real Name' }],
      ['city', { city: 'Munich' }],
      ['about', { about: 'Still hungry' }],
      ['pronouns', { pronouns: 'they/them' }],
    ])(
      'refuses a client changing %s',
      async (_field, change: Record<string, unknown>) => {
        await assertFails(
          updateDoc(doc(asConsumer(), 'users', CONSUMER), change),
        );
      },
    );

    it('refuses a client removing text it may not change', async () => {
      await assertFails(
        updateDoc(doc(asConsumer(), 'users', CONSUMER), {
          about: deleteField(),
        }),
      );
    });

    /**
     * App 1.2.0 sends every profile field with each save, an absent city or
     * about as `''`. On a document `buildNewUserProfile` wrote, which has
     * neither field, that is not a change (GitHub issue #2369).
     */
    describe('a 1.2.0 save on a new account (issue #2369)', () => {
      beforeEach(async () => {
        await testEnv.withSecurityRulesDisabled(async (context) => {
          await setDoc(doc(context.firestore(), 'users', CONSUMER), {
            userId: CONSUMER,
            displayName: 'Consumer',
            fullName: '',
            email: 'consumer@test.com',
            photoUrl: '',
            countryCodes: [],
            public: false,
            subscriptionTier: 0,
          });
        });
      });

      const legacySave = (change: Record<string, unknown>): Promise<void> =>
        updateDoc(doc(asConsumer(), 'users', CONSUMER), {
          displayName: 'Consumer',
          fullName: '',
          email: 'consumer@test.com',
          photoUrl: '',
          city: '',
          about: '',
          pronouns: deleteField(),
          public: false,
          updatedAt: '2026-11-29T18:38:49.771Z',
          updatedAtTimestamp: 1795977529771,
          ...change,
        });

      it('lets it switch the profile to public', async () => {
        await assertSucceeds(legacySave({ public: true }));
      });

      it.each([
        ['city', { city: 'Bern' }],
        ['about', { about: 'Unchecked' }],
        ['fullName', { fullName: 'Real Name' }],
        ['displayName', { displayName: 'Renamed' }],
        ['pronouns', { pronouns: 'he/him' }],
      ])(
        'still refuses it changing %s',
        async (_field, change: Record<string, unknown>) => {
          await assertFails(legacySave(change));
        },
      );
    });

    it('lets a first write carry the text fields only empty', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await deleteDoc(doc(context.firestore(), 'users', CONSUMER));
      });

      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER), {
          userId: CONSUMER,
          displayName: '',
          about: 'Unchecked',
        }),
      );
      await assertSucceeds(
        setDoc(doc(asConsumer(), 'users', CONSUMER), {
          userId: CONSUMER,
          displayName: '',
          fullName: '',
          email: 'consumer@test.com',
        }),
      );
    });
  });

  it('lets an account follow another and refuses forging somebody else’s follow', async () => {
    await updateDoc(doc(asStranger(), 'users', STRANGER), { public: true });

    await assertSucceeds(
      setDoc(doc(asConsumer(), 'users', STRANGER, 'followers', CONSUMER), {
        followerUid: CONSUMER,
        followedUid: STRANGER,
      }),
    );
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'users', CONSUMER, 'following', STRANGER), {
        followerUid: CONSUMER,
        followedUid: STRANGER,
      }),
    );
    await assertFails(
      setDoc(
        doc(asConsumer(), 'users', STRANGER, 'followers', OTHER_BUSINESS),
        {
          followerUid: OTHER_BUSINESS,
          followedUid: STRANGER,
        },
      ),
    );
    await assertFails(
      setDoc(doc(asConsumer(), 'users', STRANGER, 'following', CONSUMER), {
        followerUid: STRANGER,
        followedUid: CONSUMER,
      }),
    );
  });

  /**
   * A private profile is followed by request (issue #2164): only the
   * `acceptFollowRequest` callable writes its edges, so a client may not. Both
   * seeded profiles are private, as a new account is written.
   */
  describe('follow edges onto a private profile (issue #2164)', () => {
    const EDGE = { followerUid: CONSUMER, followedUid: STRANGER };

    it('refuses a client writing either edge onto a private profile', async () => {
      await assertFails(
        setDoc(
          doc(asConsumer(), 'users', STRANGER, 'followers', CONSUMER),
          EDGE,
        ),
      );
      await assertFails(
        setDoc(
          doc(asConsumer(), 'users', CONSUMER, 'following', STRANGER),
          EDGE,
        ),
      );
    });

    it('refuses it on a profile that is explicitly private', async () => {
      await updateDoc(doc(asStranger(), 'users', STRANGER), { public: false });

      await assertFails(
        setDoc(
          doc(asConsumer(), 'users', STRANGER, 'followers', CONSUMER),
          EDGE,
        ),
      );
      await assertFails(
        setDoc(
          doc(asConsumer(), 'users', CONSUMER, 'following', STRANGER),
          EDGE,
        ),
      );
    });

    it('refuses rewriting an edge that already exists onto a private profile', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();

        await setDoc(doc(db, 'users', STRANGER, 'followers', CONSUMER), EDGE);
        await setDoc(doc(db, 'users', CONSUMER, 'following', STRANGER), EDGE);
      });

      await assertFails(
        setDoc(doc(asConsumer(), 'users', STRANGER, 'followers', CONSUMER), {
          ...EDGE,
          acceptedAt: '2026-11-19T10:00:00.000Z',
        }),
      );
      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER, 'following', STRANGER), {
          ...EDGE,
          acceptedAt: '2026-11-19T10:00:00.000Z',
        }),
      );
    });

    it('lets the follower delete their own edges onto a private profile', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();

        await setDoc(doc(db, 'users', STRANGER, 'followers', CONSUMER), EDGE);
        await setDoc(doc(db, 'users', CONSUMER, 'following', STRANGER), EDGE);
      });

      await assertSucceeds(
        deleteDoc(doc(asConsumer(), 'users', STRANGER, 'followers', CONSUMER)),
      );
      await assertSucceeds(
        deleteDoc(doc(asConsumer(), 'users', CONSUMER, 'following', STRANGER)),
      );
    });

    it('lets the follower delete their own edges onto a public profile, and nobody else', async () => {
      await updateDoc(doc(asStranger(), 'users', STRANGER), { public: true });
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();

        await setDoc(doc(db, 'users', STRANGER, 'followers', CONSUMER), EDGE);
        await setDoc(doc(db, 'users', CONSUMER, 'following', STRANGER), EDGE);
      });

      await assertFails(
        deleteDoc(doc(asOwner(), 'users', STRANGER, 'followers', CONSUMER)),
      );
      await assertFails(
        deleteDoc(doc(asOwner(), 'users', CONSUMER, 'following', STRANGER)),
      );
      await assertSucceeds(
        deleteDoc(doc(asConsumer(), 'users', STRANGER, 'followers', CONSUMER)),
      );
      await assertSucceeds(
        deleteDoc(doc(asConsumer(), 'users', CONSUMER, 'following', STRANGER)),
      );
    });

    it('refuses an edge onto an account that does not exist', async () => {
      await assertFails(
        setDoc(
          doc(asConsumer(), 'users', CONSUMER, 'following', 'nobody-uid'),
          {
            followerUid: CONSUMER,
            followedUid: 'nobody-uid',
          },
        ),
      );
    });
  });

  it('keeps push installations to the account that registered them', async () => {
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'users', CONSUMER, 'pushTokens', 'token-1'), {
        installationId: 'installation-1',
        enabled: true,
      }),
    );
    await assertFails(
      setDoc(doc(asConsumer(), 'users', STRANGER, 'pushTokens', 'token-9'), {
        installationId: 'installation-9',
      }),
    );
  });

  it('refuses deleting a profile from a client', async () => {
    await assertFails(deleteDoc(doc(asConsumer(), 'users', CONSUMER)));
  });

  /**
   * A block is written by the `blockUser` callable and read by the blocker
   * alone (issue #1609). The blocked account reading either side would tell
   * them about it, and a client write could skip the follow removal.
   */
  describe('blocks', () => {
    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        const edge = { blockerUid: CONSUMER, blockedUid: STRANGER };

        await setDoc(doc(db, 'users', CONSUMER, 'blocked', STRANGER), edge);
        await setDoc(doc(db, 'users', STRANGER, 'blockedBy', CONSUMER), edge);
      });
    });

    it('lets the blocker read their own block list', async () => {
      await assertSucceeds(
        getDocs(collection(asConsumer(), 'users', CONSUMER, 'blocked')),
      );
    });

    it('refuses the blocked account either side of the block', async () => {
      await assertFails(
        getDoc(doc(asStranger(), 'users', CONSUMER, 'blocked', STRANGER)),
      );
      await assertFails(
        getDocs(collection(asStranger(), 'users', STRANGER, 'blockedBy')),
      );
    });

    it('refuses the blocker the mirror under the blocked account', async () => {
      await assertFails(
        getDoc(doc(asConsumer(), 'users', STRANGER, 'blockedBy', CONSUMER)),
      );
    });

    it('refuses writing a block from a client', async () => {
      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER, 'blocked', OWNER), {
          blockerUid: CONSUMER,
          blockedUid: OWNER,
        }),
      );
      await assertFails(
        deleteDoc(doc(asConsumer(), 'users', CONSUMER, 'blocked', STRANGER)),
      );
      await assertFails(
        deleteDoc(doc(asStranger(), 'users', STRANGER, 'blockedBy', CONSUMER)),
      );
    });
  });

  /**
   * A timeline is read by its member alone and written by the backend alone
   * (issue #2385): it says whom the member follows, and an entry a client
   * could write would put any Bite in front of them.
   */
  describe('timelines', () => {
    const entry = { biteId: 'bite-1', authorUid: STRANGER };

    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
          doc(context.firestore(), 'users', CONSUMER, 'timeline', 'bite-1'),
          entry,
        );
      });
    });

    it('lets a member read their own timeline', async () => {
      await assertSucceeds(
        getDocs(collection(asConsumer(), 'users', CONSUMER, 'timeline')),
      );
      await assertSucceeds(
        getDoc(doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-1')),
      );
    });

    it("refuses reading somebody else's timeline", async () => {
      await assertFails(
        getDocs(collection(asStranger(), 'users', CONSUMER, 'timeline')),
      );
      await assertFails(
        getDoc(doc(asStranger(), 'users', CONSUMER, 'timeline', 'bite-1')),
      );
    });

    it('refuses writing a timeline entry from a client', async () => {
      await assertFails(
        setDoc(
          doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-2'),
          entry,
        ),
      );
      await assertFails(
        deleteDoc(doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-1')),
      );
      await assertFails(
        setDoc(
          doc(asStranger(), 'users', CONSUMER, 'timeline', 'bite-2'),
          entry,
        ),
      );
    });

    /** The one client write (issue #2470): the member marks an entry opened. */
    it('lets a member set viewedAt on their own existing entry', async () => {
      await assertSucceeds(
        updateDoc(doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-1'), {
          viewedAt: '2026-12-08T10:00:00.000Z',
        }),
      );
    });

    it('refuses any other field, another member, or a non-string viewedAt', async () => {
      await assertFails(
        updateDoc(doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-1'), {
          viewedAt: '2026-12-08T10:00:00.000Z',
          authorUid: CONSUMER,
        }),
      );
      await assertFails(
        updateDoc(doc(asStranger(), 'users', CONSUMER, 'timeline', 'bite-1'), {
          viewedAt: '2026-12-08T10:00:00.000Z',
        }),
      );
      await assertFails(
        updateDoc(doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-1'), {
          viewedAt: 1,
        }),
      );
    });

    it('refuses creating an entry with only viewedAt', async () => {
      await assertFails(
        setDoc(doc(asConsumer(), 'users', CONSUMER, 'timeline', 'bite-3'), {
          viewedAt: '2026-12-08T10:00:00.000Z',
        }),
      );
    });
  });
});

/**
 * A request to follow a private profile (issue #2163): readable by its owner
 * and its requester, and by nobody else, and written only by the callables.
 * The requester reads one that may not exist, to know what their button says,
 * so a missing document is part of what is tested.
 */
describe('follow requests', () => {
  const REQUEST = `${CONSUMER}_${STRANGER}`;

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'followRequests', REQUEST), {
        ownerUid: CONSUMER,
        requesterUid: STRANGER,
        createdAt: '2026-11-19T10:00:00.000Z',
      });
    });
  });

  it('lets the owner read the request and list those addressed to them', async () => {
    await assertSucceeds(getDoc(doc(asConsumer(), 'followRequests', REQUEST)));
    await assertSucceeds(
      getDocs(
        query(
          collection(asConsumer(), 'followRequests'),
          where('ownerUid', '==', CONSUMER),
        ),
      ),
    );
  });

  it('lets the requester read their request, and one they have not made', async () => {
    await assertSucceeds(getDoc(doc(asStranger(), 'followRequests', REQUEST)));
    await assertSucceeds(
      getDoc(doc(asStranger(), 'followRequests', `${OWNER}_${STRANGER}`)),
    );
    await assertSucceeds(
      getDocs(
        query(
          collection(asStranger(), 'followRequests'),
          where('requesterUid', '==', STRANGER),
        ),
      ),
    );
  });

  it('refuses anybody else, alone or by listing', async () => {
    await assertFails(getDoc(doc(asOwner(), 'followRequests', REQUEST)));
    await assertFails(getDoc(doc(asOperator(), 'followRequests', REQUEST)));
    await assertFails(getDocs(collection(asOwner(), 'followRequests')));
    await assertFails(getDocs(collection(asConsumer(), 'followRequests')));
    await assertFails(
      getDocs(
        query(
          collection(asOwner(), 'followRequests'),
          where('ownerUid', '==', CONSUMER),
        ),
      ),
    );
  });

  it('refuses writing a request from a client, its parties included', async () => {
    await assertFails(
      setDoc(doc(asStranger(), 'followRequests', `${OWNER}_${STRANGER}`), {
        ownerUid: OWNER,
        requesterUid: STRANGER,
        createdAt: '2026-11-19T10:00:00.000Z',
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'followRequests', REQUEST), {
        createdAt: '2026-11-20T10:00:00.000Z',
      }),
    );
    await assertFails(deleteDoc(doc(asConsumer(), 'followRequests', REQUEST)));
    await assertFails(deleteDoc(doc(asStranger(), 'followRequests', REQUEST)));
  });
});

describe('settings', () => {
  it('lets an account read and write only its own settings', async () => {
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'settings', CONSUMER), { theme: 'light' }),
    );
    await assertFails(getDoc(doc(asStranger(), 'settings', CONSUMER)));
    await assertFails(
      setDoc(doc(asStranger(), 'settings', CONSUMER), { theme: 'light' }),
    );
  });

  describe('dietary choices (issue #2196)', () => {
    const settingsOf = (): DocumentReference<DocumentData> =>
      doc(asConsumer(), 'settings', CONSUMER);

    it('stores lifestyle choices without consent, and religion or health ones only with it', async () => {
      await assertSucceeds(
        setDoc(settingsOf(), { dietaryChoices: ['vegan', 'alcohol-free'] }),
      );
      await assertSucceeds(
        setDoc(settingsOf(), {
          dietaryChoices: ['vegan', 'halal', 'avoids-pork'],
          dietaryConsentAt: '2026-11-25T10:00:00.000Z',
        }),
      );
      await assertSucceeds(setDoc(settingsOf(), { dietaryChoices: [] }));

      await assertFails(setDoc(settingsOf(), { dietaryChoices: ['halal'] }));
      await assertFails(
        setDoc(settingsOf(), {
          dietaryChoices: ['gluten-free'],
          dietaryConsentAt: null,
        }),
      );
    });

    it('refuses a sensitive choice kept behind a withdrawn consent', async () => {
      await assertSucceeds(
        setDoc(settingsOf(), {
          theme: 'dark',
          dietaryChoices: ['vegan', 'kosher'],
          dietaryConsentAt: '2026-11-25T10:00:00.000Z',
        }),
      );

      await assertFails(
        setDoc(settingsOf(), { dietaryConsentAt: null }, { merge: true }),
      );
      await assertSucceeds(
        setDoc(
          settingsOf(),
          { dietaryChoices: ['vegan'], dietaryConsentAt: null },
          { merge: true },
        ),
      );
    });

    it('refuses a value outside the choices, or a list that is not one', async () => {
      await assertFails(
        setDoc(settingsOf(), { dietaryChoices: ['vegan', 'keto'] }),
      );
      await assertFails(setDoc(settingsOf(), { dietaryChoices: 'vegan' }));
    });

    it('lets no other account read them', async () => {
      await assertSucceeds(
        setDoc(settingsOf(), {
          dietaryChoices: ['halal'],
          dietaryConsentAt: '2026-11-25T10:00:00.000Z',
        }),
      );

      await assertSucceeds(getDoc(settingsOf()));
      await assertFails(getDoc(doc(asStranger(), 'settings', CONSUMER)));
      await assertFails(getDoc(doc(asOperator(), 'settings', CONSUMER)));
    });
  });
});

describe('backend-owned collections', () => {
  it('keep the digest-only posting-streak aggregates from every app (issue #2150)', async () => {
    await assertFails(getDoc(doc(asConsumer(), 'meta', 'postingStreakStats')));
    await assertFails(getDoc(doc(asOperator(), 'meta', 'postingStreakStats')));
    await assertFails(
      setDoc(doc(asOperator(), 'meta', 'postingStreakStats'), {
        streaksBroken: 0,
      }),
    );
  });

  it('stay readable and refuse every client write', async () => {
    await assertSucceeds(getDoc(doc(asConsumer(), 'meta', 'leaderboard')));
    await assertFails(
      setDoc(doc(asConsumer(), 'meta', 'leaderboard'), { entries: ['me'] }),
    );

    await assertSucceeds(getDoc(doc(asConsumer(), 'displayNames', 'consumer')));
    await assertFails(
      setDoc(doc(asStranger(), 'displayNames', 'consumer'), {
        userId: STRANGER,
      }),
    );

    await assertSucceeds(
      getDoc(doc(asOperator(), 'restaurantCandidates', 'candidate-1')),
    );
    await assertFails(
      updateDoc(doc(asOperator(), 'restaurantCandidates', 'candidate-1'), {
        status: 'verified',
      }),
    );
  });

  it('keeps account deletion records out of every client', async () => {
    await assertFails(
      getDoc(doc(asOperator(), 'accountDeletions', 'deletion-1')),
    );
    await assertFails(
      setDoc(doc(asConsumer(), 'accountDeletions', 'deletion-2'), {
        userId: CONSUMER,
      }),
    );
  });

  /**
   * The reported author must never learn who reported them, and the reporter
   * files through `reportBite` rather than by writing here (issue #1608).
   */
  it('lets members read dietary label counts and no client write them', async () => {
    const tally = 'bite__consumer-bite';

    await assertSucceeds(
      getDoc(doc(asConsumer(), 'dietaryLabelTallies', tally)),
    );
    await assertSucceeds(
      getDoc(doc(asStranger(), 'dietaryLabelTallies', tally)),
    );
    await assertFails(getDoc(doc(signedOut(), 'dietaryLabelTallies', tally)));
    await assertFails(
      getDoc(doc(asTableGuest(), 'dietaryLabelTallies', tally)),
    );
    // Issue #2197: the counts are the backend's alone, an operator included.
    for (const db of [asConsumer(), asStranger(), asOperator()]) {
      await assertFails(
        updateDoc(doc(db, 'dietaryLabelTallies', tally), {
          'items.consumer-bite.vegan.dispute': 99,
        }),
      );
      await assertFails(
        setDoc(doc(db, 'dietaryLabelTallies', 'bite__other-bite'), {
          items: { 'other-bite': { vegan: { dispute: 5 } } },
        }),
      );
    }
  });

  it('lets a restaurant holder get its removal queue item and nobody write it (issue #2199)', async () => {
    const removal = `${OWNED_RESTAURANT}__m1__vegan`;

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'dietaryLabelRemovals', removal), {
        restaurantId: OWNED_RESTAURANT,
        status: 'open',
      });
    });

    await assertSucceeds(
      getDoc(doc(asOwner(), 'dietaryLabelRemovals', removal)),
    );
    await assertSucceeds(
      getDoc(doc(asOperator(), 'dietaryLabelRemovals', removal)),
    );
    await assertFails(
      getDoc(doc(asConsumer(), 'dietaryLabelRemovals', removal)),
    );
    await assertFails(
      getDocs(collection(asOperator(), 'dietaryLabelRemovals')),
    );
    for (const db of [asOwner(), asOperator()]) {
      await assertFails(
        updateDoc(doc(db, 'dietaryLabelRemovals', removal), {
          status: 'confirmed',
        }),
      );
    }
  });

  it('keeps the dietary label approvals from every client (issue #2198)', async () => {
    for (const db of [asOwner(), asOperator(), asConsumer()]) {
      await assertFails(
        getDoc(doc(db, 'dietaryLabelApprovals', OWNED_RESTAURANT)),
      );
      await assertFails(
        setDoc(doc(db, 'dietaryLabelApprovals', OWNED_RESTAURANT), {
          items: {},
        }),
      );
    }
  });

  it('lets an account read only its own dietary votes, and write none', async () => {
    const own = `bite__consumer-bite__${STRANGER}`;

    await assertSucceeds(getDoc(doc(asStranger(), 'dietaryLabelVotes', own)));
    // A vote not cast yet is still the caller's to look for.
    await assertSucceeds(
      getDoc(doc(asConsumer(), 'dietaryLabelVotes', `menu__r1__${CONSUMER}`)),
    );
    await assertFails(getDoc(doc(asConsumer(), 'dietaryLabelVotes', own)));
    await assertFails(getDoc(doc(asOperator(), 'dietaryLabelVotes', own)));
    await assertFails(getDocs(collection(asStranger(), 'dietaryLabelVotes')));
    await assertFails(
      setDoc(
        doc(
          asConsumer(),
          'dietaryLabelVotes',
          `bite__consumer-bite__${CONSUMER}`,
        ),
        { uid: CONSUMER, items: {} },
      ),
    );
    await assertFails(
      updateDoc(doc(asStranger(), 'dietaryLabelVotes', own), { items: {} }),
    );
    await assertFails(deleteDoc(doc(asStranger(), 'dietaryLabelVotes', own)));
  });

  it('lets only an operator read a Bite report, and nobody write one', async () => {
    const report = `consumer-bite_${STRANGER}`;

    await assertSucceeds(getDoc(doc(asOperator(), 'biteReports', report)));
    await assertSucceeds(getDocs(collection(asOperator(), 'biteReports')));
    await assertFails(getDoc(doc(asConsumer(), 'biteReports', report)));
    await assertFails(getDoc(doc(asStranger(), 'biteReports', report)));
    await assertFails(getDocs(collection(asConsumer(), 'biteReports')));
    await assertFails(
      setDoc(doc(asConsumer(), 'biteReports', `consumer-bite_${CONSUMER}`), {
        biteId: 'consumer-bite',
        reporterUid: CONSUMER,
        reason: 'spam',
        status: 'open',
      }),
    );
    await assertFails(
      updateDoc(doc(asOperator(), 'biteReports', report), {
        status: 'dismissed',
      }),
    );
  });

  it('keeps profile reports readable by operators and written by nobody', async () => {
    const report = `${CONSUMER}_${STRANGER}`;

    await assertSucceeds(getDoc(doc(asOperator(), 'userReports', report)));
    await assertSucceeds(getDocs(collection(asOperator(), 'userReports')));
    // Neither the reported account nor the one that reported it may read it.
    await assertFails(getDoc(doc(asConsumer(), 'userReports', report)));
    await assertFails(getDoc(doc(asStranger(), 'userReports', report)));
    await assertFails(getDocs(collection(asConsumer(), 'userReports')));
    await assertFails(
      setDoc(doc(asConsumer(), 'userReports', `${STRANGER}_${CONSUMER}`), {
        reportedUid: STRANGER,
        reporterUid: CONSUMER,
        reason: 'spam',
        status: 'open',
      }),
    );
    await assertFails(
      updateDoc(doc(asOperator(), 'userReports', report), {
        status: 'dismissed',
      }),
    );
  });

  it('keeps review reports readable by operators and written by nobody', async () => {
    const report = `review-1_${STRANGER}`;

    await assertSucceeds(getDoc(doc(asOperator(), 'reviewReports', report)));
    await assertSucceeds(getDocs(collection(asOperator(), 'reviewReports')));
    // Neither the reported author nor the reporter may read it.
    await assertFails(getDoc(doc(asConsumer(), 'reviewReports', report)));
    await assertFails(getDoc(doc(asStranger(), 'reviewReports', report)));
    await assertFails(getDocs(collection(asConsumer(), 'reviewReports')));
    await assertFails(
      setDoc(doc(asConsumer(), 'reviewReports', `review-2_${CONSUMER}`), {
        reviewId: 'review-2',
        reporterUid: CONSUMER,
        reason: 'spam',
        status: 'open',
      }),
    );
    await assertFails(
      updateDoc(doc(asOperator(), 'reviewReports', report), {
        status: 'dismissed',
      }),
    );
  });

  it('lets only an operator and the author read a hidden review, and nobody write it', async () => {
    await assertSucceeds(
      getDoc(doc(asOperator(), 'hiddenReviews', 'review-1')),
    );
    await assertSucceeds(getDocs(collection(asOperator(), 'hiddenReviews')));
    await assertSucceeds(
      getDoc(doc(asConsumer(), 'hiddenReviews', 'review-1')),
    );
    // Another member cannot read the text, alone or by listing.
    await assertFails(getDoc(doc(asStranger(), 'hiddenReviews', 'review-1')));
    await assertFails(getDocs(collection(asStranger(), 'hiddenReviews')));
    await assertFails(getDocs(collection(asConsumer(), 'hiddenReviews')));
    await assertFails(
      setDoc(doc(asConsumer(), 'hiddenReviews', 'review-2'), {
        authorId: CONSUMER,
        review: 'Mine.',
      }),
    );
    await assertFails(
      updateDoc(doc(asConsumer(), 'hiddenReviews', 'review-1'), {
        review: 'Edited.',
      }),
    );
    await assertFails(
      deleteDoc(doc(asConsumer(), 'hiddenReviews', 'review-1')),
    );
    await assertFails(
      updateDoc(doc(asOperator(), 'hiddenReviews', 'review-1'), {
        reason: 'changed',
      }),
    );
  });

  it('keeps the push token index unreadable and self-written', async () => {
    await assertFails(getDoc(doc(asConsumer(), 'pushTokens', 'token-1')));
    await assertSucceeds(
      setDoc(doc(asConsumer(), 'pushTokens', 'token-2'), {
        userUid: CONSUMER,
        installationId: 'installation-1',
      }),
    );
    await assertFails(
      setDoc(doc(asStranger(), 'pushTokens', 'token-3'), {
        userUid: CONSUMER,
        installationId: 'installation-1',
      }),
    );
  });
});

/**
 * The boundary of issue #1565, from the outside.
 *
 * Everything above proves the guest reaches what is named after it. This
 * proves the other half, which had no test at all while `signedOut` was called
 * `anonymously`: a uid minted by photographing a sticker is not a BiteTribe
 * account, and the clauses written for accounts refuse it. `RD-TS-37`.
 *
 * Each of these reads succeeds for `asConsumer` in the blocks above - the same
 * uid, the same documents, a different sign-in provider - so a rule that
 * started refusing members too would fail there rather than passing here.
 */
/**
 * Every table session across every restaurant, which is the operator's view
 * (GitHub issue #1629).
 *
 * The restaurant's own view is the path-scoped block above, and it is already
 * tested there. What this pins down is that the group query is the operator's
 * alone: an owner who could run it would be reading the dining rooms of every
 * other restaurant on BiteTribe, which is the whole reason the per-restaurant
 * clause is per-restaurant.
 */
describe('the sessions of every restaurant', () => {
  const everySession = (db: Firestore): Query<DocumentData> =>
    query(
      collectionGroup(db, 'tableSessions'),
      orderBy('lastActiveAt', 'desc'),
    );

  it('lets an operator list them', async () => {
    await assertSucceeds(getDocs(everySession(asOperator())));
  });

  it('refuses the owner, the staff, a member and a table guest', async () => {
    await assertFails(getDocs(everySession(asOwner())));
    await assertFails(getDocs(everySession(asStaff())));
    await assertFails(getDocs(everySession(asConsumer())));
    await assertFails(getDocs(everySession(asTableGuest())));
    await assertFails(getDocs(everySession(signedOut())));
  });
});

describe('an anonymous table guest reaches nothing else of BiteTribe', () => {
  it('refuses it any /users document, its own uid included', async () => {
    await assertFails(getDoc(doc(asTableGuest(), 'users', STRANGER)));
    await assertFails(getDoc(doc(asTableGuest(), 'users', CONSUMER)));
  });

  it('refuses it the follow graph', async () => {
    await assertFails(
      getDocs(collection(asTableGuest(), 'users', CONSUMER, 'followers')),
    );
    await assertFails(
      getDocs(collection(asTableGuest(), 'users', CONSUMER, 'following')),
    );
  });

  it('refuses it Bites and their reactions', async () => {
    await assertFails(getDoc(doc(asTableGuest(), 'bites', 'consumer-bite')));
    await assertFails(
      getDoc(doc(asTableGuest(), 'bites', 'consumer-bite', 'likes', STRANGER)),
    );
  });

  it('refuses it reviews, bucket lists and BiteTrails', async () => {
    await assertFails(
      getDoc(doc(asTableGuest(), 'reviews', 'consumer-review')),
    );
    await assertFails(
      getDoc(doc(asTableGuest(), 'bucketlists', 'consumer-list')),
    );
    await assertFails(
      getDoc(doc(asTableGuest(), 'biteTrails', 'consumer-trail')),
    );
  });

  /**
   * The restaurant it is sitting in, and the menu it is ordering from. Neither
   * is a loss: the scan answers both through `resolveTableQrToken` and
   * `loadPublicMenu`, which assemble their answers field by field and are
   * reachable with no session at all - which is why the guest never reads
   * either document directly.
   */
  it('refuses it the restaurant and menu documents', async () => {
    await assertFails(
      getDoc(doc(asTableGuest(), 'restaurants', OWNED_RESTAURANT)),
    );
    await assertFails(getDoc(doc(asTableGuest(), 'menus', OWNED_MENU)));
  });

  it('refuses it the leaderboard, display names and candidates', async () => {
    await assertFails(getDoc(doc(asTableGuest(), 'meta', 'leaderboard')));
    await assertFails(getDoc(doc(asTableGuest(), 'displayNames', 'consumer')));
    await assertFails(
      getDoc(doc(asTableGuest(), 'restaurantCandidates', 'candidate-1')),
    );
  });

  /**
   * The scan itself still works, because the token is the one document a guest
   * reads before it has any session at all (issue #1100).
   */
  it('still lets it read the token it scanned', async () => {
    await assertSucceeds(
      getDoc(doc(asTableGuest(), 'tableTokens', ACTIVE_TOKEN)),
    );
  });
});

describe('everything else', () => {
  it('refuses a collection these rules do not name', async () => {
    await assertFails(
      setDoc(doc(asConsumer(), 'somethingNew', 'doc-1'), { value: 1 }),
    );
    await assertFails(getDoc(doc(asConsumer(), 'somethingNew', 'doc-1')));
  });

  it('refuses an unauthenticated caller everywhere', async () => {
    await assertFails(getDoc(doc(signedOut(), 'bites', 'consumer-bite')));
    await assertFails(
      setDoc(doc(signedOut(), 'bites', 'anon-bite'), { userId: CONSUMER }),
    );
    await assertFails(
      getDoc(doc(signedOut(), 'restaurants', OWNED_RESTAURANT)),
    );
  });
});
