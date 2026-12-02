// Seeds the QA project, bite-tribe-qa, with the accounts and the restaurant a
// QA test run and the release smoke test need (GitHub issue 2294).
//
//   npm run seed:qa
//
// Idempotent: run it again to put everything back the way a run expects it.
// Accounts are created or updated in place, documents are overwritten.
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

const IDENTITY = `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}`;
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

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
    `https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=multipart`,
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

// --- blog demo --------------------------------------------------------------

/**
 * The blog demo (epic #2393, issue #2397): qa-creator's weekend in Bern. Five
 * Bites with real photos (tools/seed-qa-demo, credits in its README), the trip
 * they fall into, a BiteTrail of all five, and a draft post that uses every
 * block type. The seed writes the draft only: publishing goes through the
 * Bite Creator app, which is App Check gated, and checks the post as a real
 * one would be checked.
 */
const CREATOR = 'qa-creator';
const DEMO_PHOTOS = resolve('tools/seed-qa-demo');
const DEMO_TRIP_ID = 'qa-creator-trip-bern';
const DEMO_TRAIL_ID = 'qa-creator-trail-bern';
const DEMO_POST_ID = 'qa-creator-post-bern';
const DEMO_VIDEO_ID = 'JVycg6vBM9w'; // Switzerland Tourism, "How to Eat Cheese Fondue"
const BERN = { latitude: 46.948, longitude: 7.4474 };

/** [id, name, place, price, rating, description, photo, eaten at (UTC)] */
const DEMO_BITES = [
  [
    'qa-creator-bite-fondue',
    'Cheese fondue',
    'Demo Stübli',
    29,
    5,
    'Moitié-moitié, Gruyère and Vacherin, with bread cubes and a glass of white.',
    'fondue.jpg',
    '2026-10-16T18:30:00Z',
  ],
  [
    'qa-creator-bite-zopf',
    'Butterzopf',
    'Demo Beck',
    6.5,
    4,
    'The Sunday plaited loaf, on a Saturday. Butter and jam, nothing else.',
    'zopf.jpg',
    '2026-10-17T07:30:00Z',
  ],
  [
    'qa-creator-bite-roesti',
    'Rösti',
    'Demo Beiz',
    18.5,
    5,
    'Crisp outside, soft inside, fried in butter in a small pan.',
    'roesti.jpg',
    '2026-10-17T11:00:00Z',
  ],
  [
    'qa-creator-bite-meringues',
    'Meringues with double cream',
    'Demo Café',
    12,
    4,
    'Meringues as big as a fist, under a spoon of Gruyère double cream.',
    'meringues.jpg',
    '2026-10-17T14:00:00Z',
  ],
  [
    'qa-creator-bite-berner-platte',
    'Berner Platte',
    'Demo Gasthaus',
    34,
    5,
    'Smoked pork, tongue sausage, sauerkraut and potatoes on one plate.',
    'berner-platte.jpg',
    '2026-10-18T11:30:00Z',
  ],
];

const paragraph = (...content) => ({ type: 'paragraph', content });
const text = (value, ...marks) =>
  marks.length
    ? { type: 'text', text: value, marks }
    : { type: 'text', text: value };
const textBlock = (id, ...content) => ({
  id,
  type: 'text',
  doc: { type: 'doc', content },
});
const biteBlock = (id, biteId) => ({ id, type: 'bite', biteId });

const seedBlogDemo = async () => {
  for (const [
    id,
    name,
    place,
    price,
    rating,
    description,
    photo,
    eatenAt,
  ] of DEMO_BITES) {
    const at = Date.parse(eatenAt);

    await put(`bites/${id}`, {
      id,
      userId: CREATOR,
      name,
      description,
      place,
      price,
      currency: 'CHF',
      rating,
      position: BERN,
      geohash: geohashForLocation([BERN.latitude, BERN.longitude]),
      city: 'Bern',
      country: 'Switzerland',
      countryCode: 'CH',
      tags: [],
      taggedUserIds: [],
      createdAt: new Date(at).toISOString(),
      createdAtTimestamp: at,
    });
    await uploadPhoto('bites', id, resolve(DEMO_PHOTOS, photo));
  }

  const now = Date.now();
  const stamp = {
    createdAt: new Date(now).toISOString(),
    createdAtTimestamp: now,
    updatedAt: new Date(now).toISOString(),
    updatedAtTimestamp: now,
  };

  await put(`trips/${DEMO_TRIP_ID}`, {
    id: DEMO_TRIP_ID,
    userId: CREATOR,
    title: 'A weekend in Bern',
    startDate: '2026-10-16',
    endDate: '2026-10-18',
    ...stamp,
  });

  await put(`biteTrails/${DEMO_TRAIL_ID}`, {
    id: DEMO_TRAIL_ID,
    ownerId: CREATOR,
    name: 'Bern in five Bites',
    description: 'Fondue, Zopf, Rösti, meringues and a Berner Platte.',
    location: 'Bern, Switzerland',
    biteIds: DEMO_BITES.map(([id]) => id),
    price: 0,
    currency: 'CHF',
    ownerName: 'qacreator',
    ownerImagePath: '',
    imagePath: '',
    ...stamp,
  });
  await uploadPhoto(
    'biteTrails',
    DEMO_TRAIL_ID,
    resolve(DEMO_PHOTOS, 'berner-platte.jpg'),
  );

  // Merged, not overwritten: the fields `publishBlogPost` writes (slug,
  // publishedAtTimestamp, ...) survive a re-run, so a live post stays live.
  // No `id` field: the rules allow a post only the fields the app writes.
  await merge(`blogPosts/${DEMO_POST_ID}`, {
    ownerId: CREATOR,
    tripId: DEMO_TRIP_ID,
    title: '48 hours of eating in Bern',
    blocks: [
      textBlock(
        'intro',
        paragraph(
          text(
            'Bern is small enough to walk in a day and old enough to have a dish for every hour of it. This is one weekend, eaten from Friday night to Sunday lunch.',
          ),
        ),
      ),
      { id: 'friday', type: 'heading', text: 'Friday: fondue in the old town' },
      textBlock(
        'friday-text',
        paragraph(
          text('Start where everybody starts: a '),
          text('caquelon', { type: 'italic' }),
          text(
            ' of moitié-moitié. Drop your bread and you buy the next round.',
          ),
        ),
      ),
      biteBlock('friday-fondue', 'qa-creator-bite-fondue'),
      textBlock(
        'video-intro',
        paragraph(text('Not sure how it works? Switzerland Tourism explains:')),
      ),
      { id: 'video', type: 'youtube', videoId: DEMO_VIDEO_ID },
      { id: 'saturday', type: 'heading', text: 'Saturday: bakery to café' },
      textBlock(
        'saturday-text',
        paragraph(text('Three stops, all inside the arcades:')),
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [paragraph(text('Butterzopf for breakfast'))],
            },
            { type: 'listItem', content: [paragraph(text('Rösti for lunch'))] },
            {
              type: 'listItem',
              content: [
                paragraph(
                  text('Meringues with '),
                  text('double cream', { type: 'bold' }),
                  text(' in the afternoon'),
                ),
              ],
            },
          ],
        },
      ),
      biteBlock('saturday-zopf', 'qa-creator-bite-zopf'),
      biteBlock('saturday-roesti', 'qa-creator-bite-roesti'),
      biteBlock('saturday-meringues', 'qa-creator-bite-meringues'),
      { id: 'sunday', type: 'heading', text: 'Sunday: the Berner Platte' },
      textBlock(
        'sunday-text',
        paragraph(
          text(
            'Leave room. It arrives on one plate and it is meant for one person.',
          ),
        ),
      ),
      biteBlock('sunday-platte', 'qa-creator-bite-berner-platte'),
      textBlock(
        'trail-intro',
        paragraph(text('All five, in order, as a BiteTrail:')),
      ),
      { id: 'trail', type: 'biteTrail', biteTrailId: DEMO_TRAIL_ID },
    ],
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
await seedBlogDemo();

console.log(`restaurant ${RESTAURANT_ID}, menu ${MENU_ID}, table ${TABLE_ID}`);
console.log('Consumer menu: https://bite-tribe-qa.web.app/m/qa-trattoria');
console.log(`Table 1:       https://bite-tribe-qa.web.app/t/${TABLE_TOKEN}`);
console.log('Business:      https://bite-tribe-qa-business.web.app');
console.log('Admin:         https://bite-tribe-qa-admin.web.app');
console.log(
  `Creator:       https://bite-tribe-qa-creator.web.app/blog/${DEMO_POST_ID} (publish it there)`,
);
console.log(`Passwords:     ${ACCOUNTS_FILE}`);
