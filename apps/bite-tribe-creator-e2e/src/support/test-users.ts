/**
 * Users seeded into the Firebase Auth emulator via
 * apps/bite-tribe-firebase/.firebase-export/auth_export/accounts.json.
 * Keep in sync with that export.
 *
 * `creator` holds `creator` and nothing else: the role the app and the rules
 * require to make a BiteTrail (issue #2328). `withoutRoles` holds no role and
 * `business` holds `business` alone; both are what the deny cases sign in as,
 * because neither may make a BiteTrail any more.
 */
export const TEST_USERS = {
  creator: {
    uid: 'sKjq4POYpxuV27V3JIJfshUre4Cw',
    email: 'test2@test.com',
    password: 'Test4711',
  },
  withoutRoles: {
    uid: 'helULN26hP9Qeig6NQLIEcEe3AP6',
    email: 'test@test.com',
    password: 'Test4711',
  },
  business: {
    uid: 'gSJki3B6jFSYQWlZZSUtb58iN7tA',
    email: 'organisation@test.com',
    password: 'Test4711',
  },
} as const;
