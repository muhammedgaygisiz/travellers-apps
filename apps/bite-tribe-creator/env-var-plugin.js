const { join } = require('node:path');
const {
  createEnvVarPlugin,
  FIREBASE_ENV_KEYS,
} = require('../../tools/env-var-plugin');

const workspaceRoot = join(__dirname, '../..');

// The creator app signs in against its own hosting domain, so it opts into
// that one key on top of the shared Firebase set, as the business and admin
// apps do. Which app the bundle is comes from `environment.isCreator`.
module.exports = createEnvVarPlugin({
  workspaceRoot,
  allowedKeys: [
    ...FIREBASE_ENV_KEYS,
    'NX_APP_BITE_TRIBE_CREATOR_AUTH_DOMAIN',
    // The QA site in QA builds, so a trail's "View in BiteTribe" link and the
    // no-Bites hint open QA; unset, they name bitetribe.app (#2330).
    'NX_APP_BITE_TRIBE_LINK_ORIGIN',
  ],
  // Names the bundle for analytics, as the business app's flag does: the
  // creator app owns `blog_post_publish` and `blog_post_unpublish` (#2399).
  staticValues: { NX_APP_BITE_TRIBE_IS_CREATOR: 'true' },
});
