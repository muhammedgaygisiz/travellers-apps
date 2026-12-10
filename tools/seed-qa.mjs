// Seeds the QA project, bite-tribe-qa, with the accounts and the restaurant a
// QA test run and the release smoke test need (GitHub issue 2294).
//
//   npm run seed:qa
//
// Idempotent: run it again to put everything back the way a run expects it.
// Accounts are created or updated in place, documents are overwritten.
//
//   npm run seed:qa -- --emulator
//
// --emulator seeds the local emulators instead, started for the same project
// (`firebase emulators:start --project bite-tribe-qa`), so an emulator run of a
// launch test works on the same accounts and documents as its QA run. The
// accounts then get the emulator's shared password and no file is written.
//
// Credentials: GOOGLE_APPLICATION_CREDENTIALS when set (CI, the QA deploy
// account), otherwise the gcloud CLI's own login. Both work through the admin
// REST APIs, which App Check does not gate.
//
// Passwords: the QA sites are on the public internet, so the accounts get
// generated passwords rather than the emulator's shared one. They live in
// apps/bite-tribe-firebase/.qa-accounts.env (gitignored), which this script
// creates on its first run and reads on every later one; in CI they come from
// the environment. Nothing here prints them.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { geohashForLocation } from 'geofire-common';

const PROJECT = 'bite-tribe-qa';
const EMULATOR = process.argv.includes('--emulator');
/** The password every emulator account shares; see the E2E test users. */
const EMULATOR_PASSWORD = 'Test4711';
const ACCOUNTS_FILE = resolve('apps/bite-tribe-firebase/.qa-accounts.env');

/**
 * Fixed ids, so every run updates the same accounts and documents.
 * `displayName` is the claimed, unique name a profile shows; `public` decides
 * whether following the account needs an approval.
 */
const ACCOUNTS = [
  {
    key: 'OWNER',
    localId: 'qa-owner',
    email: 'qa-owner@bitetribe.app',
    name: 'QA Owner',
    displayName: 'qaowner',
    roles: ['business'],
  },
  {
    key: 'STAFF',
    localId: 'qa-staff',
    email: 'qa-staff@bitetribe.app',
    name: 'QA Staff',
    displayName: 'qastaff',
    roles: ['staff'],
  },
  {
    key: 'GUEST',
    localId: 'qa-guest',
    email: 'qa-guest@bitetribe.app',
    name: 'QA Guest',
    displayName: 'qaguest',
    roles: [],
  },
  {
    // A second guest with Bites of their own, so a run can like a Bite and
    // follow somebody other than itself.
    key: 'FRIEND',
    localId: 'qa-friend',
    email: 'qa-friend@bitetribe.app',
    name: 'QA Friend',
    displayName: 'qafriend',
    public: true,
    roles: [],
  },
  {
    // The blog demo's author (epic #2393): Swiss Bites, the trip they were
    // eaten on, a BiteTrail of them and a draft post, all seeded below.
    key: 'CREATOR',
    localId: 'qa-creator',
    email: 'qa-creator@bitetribe.app',
    name: 'QA Creator',
    displayName: 'qacreator',
    public: true,
    roles: ['creator'],
  },
  {
    key: 'ADMIN',
    localId: 'qa-admin',
    email: 'qa-admin@bitetribe.app',
    name: 'QA Admin',
    displayName: 'qaadmin',
    roles: ['admin'],
  },
];

const RESTAURANT_ID = 'qa-trattoria';
const MENU_ID = 'qa-menu-trattoria';
const ROOM_ID = 'qa-room';
const TABLE_ID = 'qa-table-1';
const VISIT_ID = 'qa-visit-1';
/** Crockford-style alphabet the backend accepts: no I, L, O or U. */
const TABLE_TOKEN = 'QAQAQAQAQAQAQAQAQAQAQAQA01';

// --- credentials ----------------------------------------------------------

const accessToken = async () => {
  if (EMULATOR) {
    // The emulators accept this as an admin credential.
    return 'owner';
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    const { GoogleAuth } = await import('google-auth-library');
    const auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });

    return (await auth.getAccessToken()) ?? '';
  }

  return execFileSync('gcloud', ['auth', 'print-access-token'], {
    encoding: 'utf8',
  }).trim();
};

const passwords = () => {
  if (EMULATOR) {
    return Object.fromEntries(
      ACCOUNTS.map(({ key }) => [key, EMULATOR_PASSWORD]),
    );
  }

  const fromEnv = Object.fromEntries(
    ACCOUNTS.map(({ key }) => [key, process.env[`QA_${key}_PASSWORD`]]),
  );

  if (Object.values(fromEnv).every(Boolean)) {
    return fromEnv;
  }

  const stored = existsSync(ACCOUNTS_FILE)
    ? Object.fromEntries(
        readFileSync(ACCOUNTS_FILE, 'utf8')
          .split('\n')
          .map((line) => line.match(/^QA_(\w+)_PASSWORD=(.*)$/))
          .filter(Boolean)
          .map(([, key, value]) => [key, value]),
      )
    : {};

  const all = Object.fromEntries(
    ACCOUNTS.map(({ key }) => [
      key,
      stored[key] || randomBytes(18).toString('base64url'),
    ]),
  );

  writeFileSync(
    ACCOUNTS_FILE,
    [
      '# QA test accounts (tools/seed-qa.mjs). Gitignored; keep it that way.',
      ...ACCOUNTS.flatMap(({ key, email }) => [
        `QA_${key}_EMAIL=${email}`,
        `QA_${key}_PASSWORD=${all[key]}`,
      ]),
      '',
    ].join('\n'),
    { mode: 0o600 },
  );

  return all;
};

// --- REST helpers -----------------------------------------------------------

let token = '';

const call = async (url, body, method = 'POST') => {
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-goog-user-project': PROJECT,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(
      `${method} ${url.split('?')[0]} ${response.status}: ${text}`,
    );
  }

  return text ? JSON.parse(text) : {};
};

const IDENTITY = EMULATOR
  ? `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}`
  : `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}`;
const FIRESTORE = `${
  EMULATOR ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com'
}/v1/projects/${PROJECT}/databases/(default)/documents`;
const STORAGE = EMULATOR
  ? 'http://127.0.0.1:9199'
  : 'https://storage.googleapis.com';

const value = (v) => {
  if (typeof v === 'boolean') return { booleanValue: v };
  if (Number.isInteger(v)) return { integerValue: String(v) };
  if (typeof v === 'number') return { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  return {
    mapValue: {
      fields: Object.fromEntries(
        Object.entries(v).map(([key, inner]) => [key, value(inner)]),
      ),
    },
  };
};

const put = (path, doc) =>
  call(
    `${FIRESTORE}/${path}`,
    {
      fields: Object.fromEntries(
        Object.entries(doc).map(([key, inner]) => [key, value(inner)]),
      ),
    },
    'PATCH',
  );

/** Only the listed fields, so a write leaves the rest of the document alone. */
const merge = (path, doc) =>
  call(
    `${FIRESTORE}/${path}?${Object.keys(doc)
      .map((key) => `updateMask.fieldPaths=${key}`)
      .join('&')}`,
    {
      fields: Object.fromEntries(
        Object.entries(doc).map(([key, inner]) => [key, value(inner)]),
      ),
    },
    'PATCH',
  );

/** Deletes a document; deleting one that is not there succeeds. */
const remove = (path) => call(`${FIRESTORE}/${path}`, undefined, 'DELETE');

/** Whether a document exists; the admin REST API answers 404 when not. */
const exists = async (path) => {
  const response = await fetch(
    `${FIRESTORE}/${path}?mask.fieldPaths=__name__`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-goog-user-project': PROJECT,
      },
    },
  );

  if (response.status === 404) {
    return false;
  }

  if (!response.ok) {
    throw new Error(`GET ${path} ${response.status}: ${await response.text()}`);
  }

  return true;
};

/**
 * Writes a document that carries a photo, then uploads the photo, unless the
 * stored document already has a checked one. Uploading again gives the photo
 * a new download token, and every URL handed out before - a published blog
 * post's, a page in a CDN cache - then answers 403. So a kept photo is left
 * alone and only the listed fields are merged, which leaves `imagePath` and
 * `imageStatus` as the Storage trigger wrote them.
 */
const putWithPhoto = async (collection, folder, id, doc, photo) => {
  const response = await fetch(
    `${FIRESTORE}/${collection}/${id}?mask.fieldPaths=imageStatus&mask.fieldPaths=imagePath`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-goog-user-project': PROJECT,
      },
    },
  );
  const fields = response.ok ? ((await response.json()).fields ?? {}) : {};
  const kept =
    fields.imageStatus?.stringValue === 'uploaded' &&
    !!fields.imagePath?.stringValue;

  if (kept) {
    const { imagePath: _path, ...rest } = doc;
    await merge(`${collection}/${id}`, rest);

    return;
  }

  await put(`${collection}/${id}`, doc);
  await uploadPhoto(folder, id, photo);
};

// --- accounts ---------------------------------------------------------------

const upsertAccount = async ({ localId, email, name, roles }, password) => {
  const found = await call(`${IDENTITY}/accounts:lookup`, {
    localId: [localId],
  });

  if (!found.users?.length) {
    await call(`${IDENTITY}/accounts`, {
      localId,
      email,
      password,
      displayName: name,
      emailVerified: true,
    });
  }

  // No password here: setting one ends every session of the account, so a
  // re-run would sign out whoever is testing. It is set once, on creation.
  await call(`${IDENTITY}/accounts:update`, {
    localId,
    email,
    displayName: name,
    emailVerified: true,
    customAttributes: JSON.stringify(roles.length ? { roles } : {}),
  });
};

/**
 * The profile a sign-up gets, and the display name onboarding claims.
 *
 * Accounts made through the admin API never reach `beforeUserCreated`, which
 * only runs for sign-ups from a client, so without this they have no profile:
 * the consumer's profile page loads forever, Edit Profile cannot save, and
 * user search finds nobody. Mirrors `buildNewUserProfile` and the two writes
 * of `claimDisplayName`. Merged, so what the app wrote since (coach marks,
 * last seen) survives a re-run.
 */
const seedProfile = async ({
  localId,
  email,
  name,
  displayName,
  public: isPublic = false,
}) => {
  const now = new Date();
  const normalizedDisplayName = displayName.toLowerCase();
  const stamp = {
    createdAt: now.toISOString(),
    createdAtTimestamp: now.getTime(),
  };

  await merge(`users/${localId}`, {
    userId: localId,
    displayName,
    normalizedDisplayName,
    fullName: name,
    email,
    photoUrl: '',
    public: isPublic,
    subscriptionTier: 0,
    emailVerified: true,
    emailVerificationRequired: false,
    emailVerificationProvider: 'password',
    emailVerificationReminderCount: 0,
    // Onboarding is done, so a run reaches the app rather than the wizard.
    onboardingCompletedAt: now.toISOString(),
    onboardingCompletedAtTimestamp: now.getTime(),
    ...stamp,
  });
  await put(`displayNames/${normalizedDisplayName}`, {
    userId: localId,
    displayName,
    normalizedDisplayName,
    ...stamp,
  });
};

// --- restaurant -------------------------------------------------------------

const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const seedRestaurant = async () => {
  const now = Date.now();

  await put(`menus/${MENU_ID}`, {
    id: MENU_ID,
    restaurantId: RESTAURANT_ID,
    currency: 'EUR',
    categories: [
      {
        id: 'qa-c-antipasti',
        title: 'Antipasti',
        subtitle: 'To share',
        items: [
          {
            id: 'qa-i-bruschetta',
            name: 'Bruschetta',
            description: 'Tomato, basil',
            price: 6.5,
            isAvailable: true,
            dietaryLabels: ['vegan'],
          },
          {
            id: 'qa-i-burrata',
            name: 'Burrata',
            description: 'With anchovies',
            price: 11.5,
            isAvailable: true,
          },
        ],
      },
      {
        id: 'qa-c-pizze',
        title: 'Pizze',
        items: [
          {
            id: 'qa-i-margherita',
            name: 'Margherita',
            description: 'San Marzano, fior di latte',
            price: 0,
            isAvailable: true,
            dietaryLabels: ['vegetarian'],
            variants: [
              {
                id: 'qa-v-regular',
                name: 'Regular',
                description: '',
                price: 9,
              },
              { id: 'qa-v-large', name: 'Large', description: '', price: 13 },
            ],
          },
          {
            id: 'qa-i-diavola',
            name: 'Diavola',
            description: 'Spicy salame',
            price: 11.5,
            isAvailable: true,
            optionGroups: [
              {
                id: 'qa-g-heat',
                name: 'How hot',
                required: true,
                choices: [
                  { id: 'qa-ch-medium', name: 'Medium' },
                  { id: 'qa-ch-hot', name: 'Hot' },
                ],
              },
            ],
          },
        ],
        extrasBlock: {
          description: 'Add to any pizza',
          extras: [
            { id: 'qa-e-mozzarella', name: 'Extra mozzarella', price: 2 },
          ],
        },
      },
    ],
  });

  await put(`restaurants/${RESTAURANT_ID}`, {
    id: RESTAURANT_ID,
    name: 'QA Trattoria',
    description: 'The QA test restaurant. Reset by npm run seed:qa.',
    ownerUserIds: ['qa-owner'],
    claimStatus: 'claimed',
    menuId: MENU_ID,
    position: { latitude: 48.137154, longitude: 11.576124 },
    address: {
      street: 'Marienplatz 1',
      postcode: '80331',
      city: 'München',
      country: 'Germany',
    },
    openingHours: DAYS.map((day) => ({
      day,
      isOpen: true,
      timeRanges: [{ from: '00:00', to: '23:59' }],
    })),
    tableOrdering: { enabled: true, timeZone: 'Europe/Berlin' },
    // A fresh stamp on every run, so the write is never identical to what is
    // stored. Firestore treats an identical write as a no-op and raises no
    // event, so keepRestaurantGeohash (issue #2308) would not run and a
    // restaurant seeded before the trigger existed would stay without a
    // geohash - invisible to Create Bite's restaurant list.
    updatedAt: new Date(now).toISOString(),
    updatedAtTimestamp: now,
  });

  await put(`restaurantStaff/qa-staff`, { restaurantId: RESTAURANT_ID });

  // Every field `Room` requires: without `objects` the Tables view throws on
  // `room.objects.map` and never leaves "Connecting".
  await put(`restaurants/${RESTAURANT_ID}/rooms/${ROOM_ID}`, {
    id: ROOM_ID,
    name: 'Main room',
    order: 0,
    size: { width: 8000, height: 6000 },
    objects: [],
    version: 1,
  });
  await put(`restaurants/${RESTAURANT_ID}/tables/${TABLE_ID}`, {
    label: '1',
    roomId: ROOM_ID,
    seats: 4,
    enabled: true,
    shape: 'round',
    diameter: 900,
    rotation: 0,
    position: { x: 2000, y: 3000 },
  });
  await put(`tableTokens/${TABLE_TOKEN}`, {
    restaurantId: RESTAURANT_ID,
    roomId: ROOM_ID,
    tableId: TABLE_ID,
    tableLabel: '1',
    tableEnabled: true,
    status: 'active',
    issuedAt: new Date(now).toISOString(),
    issuedAtTimestamp: now,
  });
  await put(`restaurants/${RESTAURANT_ID}/visits/${VISIT_ID}`, {
    id: VISIT_ID,
    restaurantId: RESTAURANT_ID,
    tableId: TABLE_ID,
    status: 'open',
    openedAt: now,
  });
  await put(`restaurants/${RESTAURANT_ID}/tableStates/${TABLE_ID}`, {
    tableId: TABLE_ID,
    restaurantId: RESTAURANT_ID,
    status: 'occupied',
    since: now,
    updatedByUserId: 'qa-owner',
    visitId: VISIT_ID,
  });
};

const BUCKET = `${PROJECT}.firebasestorage.app`;
const BITE_PHOTO = resolve('apps/bite-tribe-e2e/src/fixtures/bite.jpg');

/**
 * Uploads a photo where the app does, `images/{folder}/{id}/`: `bites` or
 * `biteTrails`. The Storage triggers (`setBiteImagePathOnUpload`,
 * `setBiteTrailImagePathOnUpload`) then check it and write `imagePath` and
 * `imageStatus: uploaded`, exactly as for a real post. Without that status a
 * Bite is shown to its own author only (issue #1717), so the guest would never
 * see the friend's Bites, and a blog post could not be published.
 */
const uploadPhoto = async (folder, id, photo = BITE_PHOTO) => {
  // A download token in the metadata, as every client SDK upload carries:
  // the trigger builds the download URL from it, and without one the URL is
  // refused with a 401 and the card shows a broken image.
  const boundary = `seed-qa-${randomUUID()}`;
  const metadata = JSON.stringify({
    name: `images/${folder}/${id}/seed.jpg`,
    contentType: 'image/jpeg',
    metadata: { firebaseStorageDownloadTokens: randomUUID() },
  });
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`,
    ),
    readFileSync(photo),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const response = await fetch(
    `${STORAGE}/upload/storage/v1/b/${BUCKET}/o?uploadType=multipart`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'x-goog-user-project': PROJECT,
      },
      body,
    },
  );

  if (!response.ok) {
    throw new Error(
      `upload ${folder}/${id} ${response.status}: ${await response.text()}`,
    );
  }
};

/**
 * Two Bites by qa-friend at the QA restaurant, so the guest has somebody
 * else's Bite to like and a profile with Bites to follow. Each gets a photo,
 * which is what makes it visible to anybody but its author.
 */
const seedFriendBites = async () => {
  const now = Date.now();
  const bites = [
    ['qa-friend-bite-diavola', 'Diavola', 11.5, 5],
    ['qa-friend-bite-burrata', 'Burrata', 11.5, 4],
  ];

  for (const [index, [id, name, price, rating]] of bites.entries()) {
    const at = now - index * 3_600_000;

    await put(`bites/${id}`, {
      id,
      userId: 'qa-friend',
      name,
      description: 'Seeded by npm run seed:qa.',
      place: 'QA Trattoria',
      restaurantId: RESTAURANT_ID,
      price,
      currency: 'EUR',
      rating,
      position: { latitude: 48.137154, longitude: 11.576124 },
      // The feed reads Bites by geohash range, so without one a Bite exists
      // but never reaches anybody's feed.
      geohash: geohashForLocation([48.137154, 11.576124]),
      city: 'München',
      country: 'Germany',
      countryCode: 'DE',
      tags: [],
      taggedUserIds: [],
      createdAt: new Date(at).toISOString(),
      createdAtTimestamp: at,
    });
    await uploadPhoto('bites', id);
  }
};

// --- mobile vendor ----------------------------------------------------------

const VENDOR_ID = 'qa-taco-truck';
const VENDOR_NAME = 'QA Taco Truck';

/**
 * A food truck held by qa-owner, for the mobile-venues launch test (issue
 * #2349). It is mobile with its fixed address in Schwabing and no current
 * position, so the run sets one by hand or by tracking. Four of qa-friend's
 * Bites name it: two linked to it, eaten in two places far apart (Munich's
 * Olympiapark and Augsburg), which its page and the owner's dashboard count;
 * and two linked to nothing, which Guest Bites offers the owner to link or
 * dismiss. A re-run unlinks those two again and clears the dismissals.
 */
const seedMobileVendor = async () => {
  const now = Date.now();
  const fixed = { latitude: 48.162, longitude: 11.5866 };

  await put(`restaurants/${VENDOR_ID}`, {
    id: VENDOR_ID,
    name: VENDOR_NAME,
    description: 'The QA mobile vendor. Reset by npm run seed:qa.',
    ownerUserIds: ['qa-owner'],
    claimStatus: 'claimed',
    categories: ['food-truck'],
    mobile: true,
    position: fixed,
    address: {
      street: 'Leopoldstraße 50',
      postcode: '80802',
      city: 'München',
      country: 'Germany',
    },
    // A fresh stamp, so keepRestaurantGeohash runs; see seedRestaurant.
    updatedAt: new Date(now).toISOString(),
    updatedAtTimestamp: now,
  });

  const bites = [
    // [id, dish, linked, place on the globe, city]
    [
      'qa-vendor-bite-olympia',
      'Birria Taco',
      true,
      [48.1755, 11.5518],
      'München',
    ],
    [
      'qa-vendor-bite-augsburg',
      'Al Pastor',
      true,
      [48.3705, 10.8978],
      'Augsburg',
    ],
    [
      'qa-vendor-bite-unlinked-1',
      'Carnitas',
      false,
      [48.1351, 11.582],
      'München',
    ],
    [
      'qa-vendor-bite-unlinked-2',
      'Quesadilla',
      false,
      [48.1486, 11.5675],
      'München',
    ],
  ];

  for (const [
    index,
    [id, name, linked, [latitude, longitude], city],
  ] of bites.entries()) {
    const at = now - (index + 1) * 86_400_000;

    await put(`bites/${id}`, {
      id,
      userId: 'qa-friend',
      name,
      description: 'Seeded by npm run seed:qa.',
      place: VENDOR_NAME,
      // '' is how a Bite posted without a restaurant says so, and the
      // only value listUnlinkedBitesForRestaurant reads.
      restaurantId: linked ? VENDOR_ID : '',
      price: 4.5,
      currency: 'EUR',
      rating: 4,
      position: { latitude, longitude },
      geohash: geohashForLocation([latitude, longitude]),
      city,
      country: 'Germany',
      countryCode: 'DE',
      tags: ['mexican'],
      taggedUserIds: [],
      createdAt: new Date(at).toISOString(),
      createdAtTimestamp: at,
    });
    await uploadPhoto('bites', id);

    if (!linked) {
      await remove(`restaurants/${VENDOR_ID}/dismissedBiteLinks/${id}`);
    }
  }
};

// --- blog demos -------------------------------------------------------------

/**
 * The blog demos (epic #2393, issue #2397): three weekends of qa-creator's,
 * each written in the city's language - Bern in English, Istanbul in Turkish,
 * Cologne in German. Each has five Bites with real photos (tools/seed-qa-demo,
 * credits in its README), the trip they fall into, a BiteTrail of all five,
 * and a draft post that uses every block type. The trips' dates do not
 * overlap, since a trip's Bites are the author's Bites within its dates.
 *
 * The seed writes the drafts only: publishing goes through the Bite Creator
 * app, which is App Check gated, and checks each post as a real one would be.
 */
const CREATOR = 'qa-creator';
const DEMO_PHOTOS = resolve('tools/seed-qa-demo');

const paragraph = (...content) => ({ type: 'paragraph', content });
const text = (value, ...marks) =>
  marks.length
    ? { type: 'text', text: value, marks }
    : { type: 'text', text: value };
const bold = { type: 'bold' };
const italic = { type: 'italic' };
const bullets = (...items) => ({
  type: 'bulletList',
  content: items.map((item) => ({ type: 'listItem', content: [item] })),
});
const textBlock = (id, ...content) => ({
  id,
  type: 'text',
  doc: { type: 'doc', content },
});
const heading = (id, value) => ({ id, type: 'heading', text: value });
const video = (videoId) => ({ id: 'video', type: 'youtube', videoId });
const trailBlock = (biteTrailId) => ({
  id: 'trail',
  type: 'biteTrail',
  biteTrailId,
});

/**
 * One demo. Bites are [key, name, place, price, rating, description, eaten
 * at (UTC)]; the key names the Bite (`qa-creator-bite-<key>`) and its photo
 * (`<key>.jpg`). `blocks` receives a Bite block maker for a key.
 */
const DEMOS = [
  {
    key: 'bern',
    city: 'Bern',
    country: 'Switzerland',
    countryCode: 'CH',
    currency: 'CHF',
    position: { latitude: 46.948, longitude: 7.4474 },
    trip: {
      title: 'A weekend in Bern',
      startDate: '2026-10-16',
      endDate: '2026-10-18',
    },
    trail: {
      name: 'Bern in five Bites',
      description: 'Fondue, Zopf, Rösti, meringues and a Berner Platte.',
      location: 'Bern, Switzerland',
      photo: 'berner-platte',
    },
    bites: [
      [
        'fondue',
        'Cheese fondue',
        'Demo Stübli',
        29,
        5,
        'Moitié-moitié, Gruyère and Vacherin, with bread cubes and a glass of white.',
        '2026-10-16T18:30:00Z',
      ],
      [
        'zopf',
        'Butterzopf',
        'Demo Beck',
        6.5,
        4,
        'The Sunday plaited loaf, on a Saturday. Butter and jam, nothing else.',
        '2026-10-17T07:30:00Z',
      ],
      [
        'roesti',
        'Rösti',
        'Demo Beiz',
        18.5,
        5,
        'Crisp outside, soft inside, fried in butter in a small pan.',
        '2026-10-17T11:00:00Z',
      ],
      [
        'meringues',
        'Meringues with double cream',
        'Demo Café',
        12,
        4,
        'Meringues as big as a fist, under a spoon of Gruyère double cream.',
        '2026-10-17T14:00:00Z',
      ],
      [
        'berner-platte',
        'Berner Platte',
        'Demo Gasthaus',
        34,
        5,
        'Smoked pork, tongue sausage, sauerkraut and potatoes on one plate.',
        '2026-10-18T11:30:00Z',
      ],
    ],
    title: '48 hours of eating in Bern',
    blocks: (bite, trail) => [
      textBlock(
        'intro',
        paragraph(
          text(
            'Bern is small enough to walk in a day and old enough to have a dish for every hour of it. This is one weekend, eaten from Friday night to Sunday lunch.',
          ),
        ),
      ),
      heading('friday', 'Friday: fondue in the old town'),
      textBlock(
        'friday-text',
        paragraph(
          text('Start where everybody starts: a '),
          text('caquelon', italic),
          text(
            ' of moitié-moitié. Drop your bread and you buy the next round.',
          ),
        ),
      ),
      bite('friday-fondue', 'fondue'),
      textBlock(
        'video-intro',
        paragraph(text('Not sure how it works? Switzerland Tourism explains:')),
      ),
      video('JVycg6vBM9w'), // Switzerland Tourism, "How to Eat Cheese Fondue"
      heading('saturday', 'Saturday: bakery to café'),
      textBlock(
        'saturday-text',
        paragraph(text('Three stops, all inside the arcades:')),
        bullets(
          paragraph(text('Butterzopf for breakfast')),
          paragraph(text('Rösti for lunch')),
          paragraph(
            text('Meringues with '),
            text('double cream', bold),
            text(' in the afternoon'),
          ),
        ),
      ),
      bite('saturday-zopf', 'zopf'),
      bite('saturday-roesti', 'roesti'),
      bite('saturday-meringues', 'meringues'),
      heading('sunday', 'Sunday: the Berner Platte'),
      textBlock(
        'sunday-text',
        paragraph(
          text(
            'Leave room. It arrives on one plate and it is meant for one person.',
          ),
        ),
      ),
      bite('sunday-platte', 'berner-platte'),
      textBlock(
        'trail-intro',
        paragraph(text('All five, in order, as a BiteTrail:')),
      ),
      trail,
    ],
  },
  {
    key: 'istanbul',
    city: 'İstanbul',
    country: 'Türkiye',
    countryCode: 'TR',
    currency: 'TRY',
    position: { latitude: 41.0171, longitude: 28.9707 },
    trip: {
      title: "İstanbul'da bir hafta sonu",
      startDate: '2026-09-11',
      endDate: '2026-09-13',
    },
    trail: {
      name: 'Beş lokmada İstanbul',
      description: 'Simit, balık ekmek, midye dolma, lahmacun ve künefe.',
      location: 'İstanbul, Türkiye',
      photo: 'balik-ekmek',
    },
    bites: [
      [
        'simit',
        'Simit',
        'Demo Fırın',
        20,
        4,
        'Susamlı, çıtır ve sabah sıcak. Yanında bir bardak çay.',
        '2026-09-11T05:30:00Z',
      ],
      [
        'balik-ekmek',
        'Balık ekmek',
        'Demo Tekne',
        250,
        5,
        'Izgara uskumru, soğan, marul ve limon. Teknenin önünde, ayakta.',
        '2026-09-11T10:00:00Z',
      ],
      [
        'midye-dolma',
        'Midye dolma',
        'Demo Midyeci',
        150,
        5,
        'Baharatlı pilavla doldurulmuş midyeler, bol limonla.',
        '2026-09-12T15:30:00Z',
      ],
      [
        'lahmacun',
        'Acılı lahmacun',
        'Demo Lahmacun Salonu',
        180,
        4,
        'İnce hamur, acılı kıyma; maydanoz ve limonla dürüm yapılır.',
        '2026-09-12T19:00:00Z',
      ],
      [
        'kunefe',
        'Künefe',
        'Demo Künefeci',
        300,
        5,
        'Sıcak, peyniri uzayan künefe; üstünde bolca Antep fıstığı.',
        '2026-09-13T12:00:00Z',
      ],
    ],
    title: "İstanbul'da üç günde beş lezzet",
    blocks: (bite, trail) => [
      textBlock(
        'intro',
        paragraph(
          text(
            "İstanbul yürüyerek değil, yiyerek keşfedilir. Eylülde üç gün: Eminönü'nden Kadıköy'e, sokaktan sofraya beş lezzet.",
          ),
        ),
      ),
      heading('cuma', 'Cuma: simit ve balık ekmek'),
      textBlock(
        'cuma-text',
        paragraph(
          text(
            "Bir simit ve bir bardak çay olmadan gün başlamaz. Öğlen ise Eminönü'nde, teknelerin önünde bir ",
          ),
          text('balık ekmek', bold),
          text('.'),
        ),
      ),
      bite('cuma-simit', 'simit'),
      bite('cuma-balik', 'balik-ekmek'),
      textBlock(
        'video-intro',
        paragraph(
          text(
            "Sokak lezzetlerini merak edenler için Şenay Akkurt'un rehberi:",
          ),
        ),
      ),
      video('hG2TGzmEsUs'), // Şenay Akkurt, "Keşif Zamanı - İstanbul'un Sokak Lezzetleri"
      heading('cumartesi', 'Cumartesi: akşam midye, gece lahmacun'),
      textBlock(
        'cumartesi-text',
        paragraph(text('Akşamüstünden gece yarısına kadar:')),
        bullets(
          paragraph(text('Limonlu midye dolma: saymayı bırakın')),
          paragraph(
            text('Bol maydanozlu, '),
            text('acılı', italic),
            text(' lahmacun'),
          ),
          paragraph(text('Ve tabii ki bir bardak daha çay')),
        ),
      ),
      bite('cumartesi-midye', 'midye-dolma'),
      bite('cumartesi-lahmacun', 'lahmacun'),
      heading('pazar', 'Pazar: künefe'),
      textBlock(
        'pazar-text',
        paragraph(
          text(
            'Tatlıyı atlamak yok. Sıcak gelir, peyniri uzar, üstüne bolca fıstık serpilir.',
          ),
        ),
      ),
      bite('pazar-kunefe', 'kunefe'),
      textBlock(
        'trail-intro',
        paragraph(text('Beşi bir arada, sırasıyla bir BiteTrail olarak:')),
      ),
      trail,
    ],
  },
  {
    key: 'koeln',
    city: 'Köln',
    country: 'Deutschland',
    countryCode: 'DE',
    currency: 'EUR',
    position: { latitude: 50.9413, longitude: 6.9583 },
    trip: {
      title: 'Ein Wochenende in Köln',
      startDate: '2026-11-06',
      endDate: '2026-11-08',
    },
    trail: {
      name: 'Köln in fünf Bites',
      description:
        'Kölsch, Halve Hahn, Reibekuchen, Himmel un Ääd und Sauerbraten.',
      location: 'Köln, Deutschland',
      photo: 'himmel-un-aeaed',
    },
    bites: [
      [
        'koelsch',
        'Kölsch',
        'Demo Brauhaus',
        2.4,
        5,
        'Frisch gezapft in der Stange. Der Köbes bringt nach, bis der Deckel drauf ist.',
        '2026-11-06T18:00:00Z',
      ],
      [
        'halve-hahn',
        'Halve Hahn',
        'Demo Brauhaus',
        6.5,
        4,
        'Kein halbes Hähnchen: Roggenbrötchen, mittelalter Gouda, Senf und Zwiebeln.',
        '2026-11-06T19:00:00Z',
      ],
      [
        'reibekuchen',
        'Reibekuchen',
        'Demo Büdchen',
        8.9,
        4,
        'Drei knusprige Reibekuchen mit Apfelmus, direkt aus der Pfanne.',
        '2026-11-07T11:30:00Z',
      ],
      [
        'himmel-un-aeaed',
        'Himmel un Ääd',
        'Demo Weetschaff',
        15.5,
        5,
        'Kartoffelpüree, Apfelmus und gebratene Flönz mit Röstzwiebeln.',
        '2026-11-07T18:30:00Z',
      ],
      [
        'sauerbraten',
        'Rheinischer Sauerbraten',
        'Demo Gasthaus am Rhein',
        22.9,
        5,
        'Tagelang mariniert, mit Rosinensoße, Rotkohl und Klößen.',
        '2026-11-08T12:00:00Z',
      ],
    ],
    title: 'Ein Wochenende in Köln: fünf kölsche Klassiker',
    blocks: (bite, trail) => [
      textBlock(
        'intro',
        paragraph(
          text(
            'Köln isst man am besten im Brauhaus, am Büdchen und am Rhein. Ein Wochenende im November, fünf Klassiker und kein einziges halbes Hähnchen.',
          ),
        ),
      ),
      heading('freitag', 'Freitag: Kölsch und Halve Hahn'),
      textBlock(
        'freitag-text',
        paragraph(
          text('Im Brauhaus bestellt man nicht, man wird versorgt: Der '),
          text('Köbes', italic),
          text(
            ' stellt so lange Stangen hin, bis man den Bierdeckel auf das Glas legt.',
          ),
        ),
      ),
      bite('freitag-koelsch', 'koelsch'),
      bite('freitag-halve-hahn', 'halve-hahn'),
      textBlock(
        'video-intro',
        paragraph(text('Was ein Halve Hahn wirklich ist, erklärt VisitKoeln:')),
      ),
      video('OqCEuA0_k3E'), // VisitKoeln, "Halver Hahn -- Kölsche Spezialitäten im Brauhaus"
      heading('samstag', 'Samstag: Reibekuchen und Himmel un Ääd'),
      textBlock(
        'samstag-text',
        paragraph(text('Zwei Gerichte, drei Regeln:')),
        bullets(
          paragraph(text('Reibekuchen immer '), text('mit Apfelmus', bold)),
          paragraph(text('Himmel un Ääd mit Flönz, also Blutwurst')),
          paragraph(text('Danach ein Spaziergang am Rhein')),
        ),
      ),
      bite('samstag-reibekuchen', 'reibekuchen'),
      bite('samstag-himmel', 'himmel-un-aeaed'),
      heading('sonntag', 'Sonntag: Sauerbraten'),
      textBlock(
        'sonntag-text',
        paragraph(
          text(
            'Zum Abschluss der rheinische Sauerbraten, süß-sauer mit Rosinen. Am besten mit Platz für den Nachtisch, den man dann doch nicht schafft.',
          ),
        ),
      ),
      bite('sonntag-sauerbraten', 'sauerbraten'),
      textBlock(
        'trail-intro',
        paragraph(text('Alle fünf der Reihe nach als BiteTrail:')),
      ),
      trail,
    ],
  },
];

/** The draft post of each demo, for the run's closing lines. */
const demoPostId = (demo) => `qa-creator-post-${demo.key}`;

const seedBlogDemo = async (demo) => {
  const biteId = (key) => `qa-creator-bite-${key}`;
  const tripId = `qa-creator-trip-${demo.key}`;
  const trailId = `qa-creator-trail-${demo.key}`;

  for (const [
    key,
    name,
    place,
    price,
    rating,
    description,
    eatenAt,
  ] of demo.bites) {
    const at = Date.parse(eatenAt);

    await putWithPhoto(
      'bites',
      'bites',
      biteId(key),
      {
        id: biteId(key),
        userId: CREATOR,
        name,
        description,
        place,
        price,
        currency: demo.currency,
        rating,
        position: demo.position,
        geohash: geohashForLocation([
          demo.position.latitude,
          demo.position.longitude,
        ]),
        city: demo.city,
        country: demo.country,
        countryCode: demo.countryCode,
        tags: [],
        taggedUserIds: [],
        createdAt: new Date(at).toISOString(),
        createdAtTimestamp: at,
      },
      resolve(DEMO_PHOTOS, `${key}.jpg`),
    );
  }

  const now = Date.now();
  const stamp = {
    createdAt: new Date(now).toISOString(),
    createdAtTimestamp: now,
    updatedAt: new Date(now).toISOString(),
    updatedAtTimestamp: now,
  };

  await put(`trips/${tripId}`, {
    id: tripId,
    userId: CREATOR,
    ...demo.trip,
    ...stamp,
  });

  await putWithPhoto(
    'biteTrails',
    'biteTrails',
    trailId,
    {
      id: trailId,
      ownerId: CREATOR,
      name: demo.trail.name,
      description: demo.trail.description,
      location: demo.trail.location,
      biteIds: demo.bites.map(([key]) => biteId(key)),
      price: 0,
      currency: demo.currency,
      ownerName: 'qacreator',
      ownerImagePath: '',
      imagePath: '',
      ...stamp,
    },
    resolve(DEMO_PHOTOS, `${demo.trail.photo}.jpg`),
  );

  // Written once, when missing: a draft carries the author's edits and,
  // once published, the fields `publishBlogPost` writes. Writing it again
  // would stamp a new `updatedAt` on a live post and mark it "Changes not
  // live". To reset a demo post, delete it in the Creator app and re-run.
  // No `id` field: the rules allow a post only the fields the app writes.
  if (await exists(`blogPosts/${demoPostId(demo)}`)) {
    return;
  }

  await put(`blogPosts/${demoPostId(demo)}`, {
    ownerId: CREATOR,
    tripId,
    title: demo.title,
    blocks: demo.blocks(
      (id, key) => ({ id, type: 'bite', biteId: biteId(key) }),
      trailBlock(trailId),
    ),
    ...stamp,
  });
};

// --- run --------------------------------------------------------------------

token = await accessToken();
const secrets = passwords();

for (const account of ACCOUNTS) {
  await upsertAccount(account, secrets[account.key]);
  await seedProfile(account);
  console.log(
    `account ${account.email} (${account.roles.join(', ') || 'guest'})`,
  );
}

await seedRestaurant();
await seedFriendBites();
await seedMobileVendor();
for (const demo of DEMOS) {
  await seedBlogDemo(demo);
}

console.log(`restaurant ${RESTAURANT_ID}, menu ${MENU_ID}, table ${TABLE_ID}`);
console.log(`mobile vendor ${VENDOR_ID}`);
if (EMULATOR) {
  console.log(`Emulator accounts share the password ${EMULATOR_PASSWORD}.`);
  process.exit(0);
}
console.log('Consumer menu: https://bite-tribe-qa.web.app/m/qa-trattoria');
console.log(`Table 1:       https://bite-tribe-qa.web.app/t/${TABLE_TOKEN}`);
console.log('Business:      https://bite-tribe-qa-business.web.app');
console.log('Admin:         https://bite-tribe-qa-admin.web.app');
for (const demo of DEMOS) {
  console.log(
    `Creator:       https://bite-tribe-qa-creator.web.app/blog/${demoPostId(demo)} (publish it there)`,
  );
}
console.log(`Passwords:     ${ACCOUNTS_FILE}`);
