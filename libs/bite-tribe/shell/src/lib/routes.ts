import { Route, Routes } from '@angular/router';
import { withAuthRoutes } from 'auth';
import { authGuard, freshSessionGuard, startGuard } from 'ta-firestore';
import {
  biteTitleResolver,
  restaurantMenuGuard,
  spotTitleResolver,
} from 'bite-tribe/store';
import {
  gateAuthenticatedRoutes,
  onboardingCompletedGuard,
  publicMenuGuard,
} from 'bite-tribe/onboarding-guards';
import { OnboardingContainerComponent } from 'bite-tribe/onboarding';
import { PATH, PUBLIC_MENU_RESTAURANT_PARAM } from 'utils';
import { withUnknownRoute } from './with-unknown-route';

const APP_ROUTES: Routes = [
  {
    path: PATH.START,
    loadComponent: () =>
      import('bite-tribe/start').then((m) => m.StartComponent),
    title: 'Welcome',
    canActivate: [startGuard],
  },
  {
    path: PATH.HOME,
    loadComponent: () => import('bite-tribe/home').then((m) => m.HomeContainer),
    canActivate: [authGuard],
    title: 'Bites',
  },
  {
    path: `${PATH.HOME}/map-view`,
    loadComponent: () =>
      import('bite-tribe/map').then((m) => m.HomeMapContainerComponent),
    canActivate: [authGuard],
    title: 'Bites',
  },
  {
    path: PATH.SEARCH,
    loadComponent: () =>
      import('bite-tribe/search').then((m) => m.SearchContainer),
    canActivate: [authGuard],
    title: 'Search',
  },
  {
    path: PATH.MY_VISITS,
    loadComponent: () => import('visits-page').then((m) => m.MyVisitsContainer),
    canActivate: [authGuard],
    title: 'My visits',
  },
  {
    // Addressable on its own: a kept link, and the notification of issue #1112,
    // both arrive here without the list above having been loaded.
    path: `${PATH.MY_VISITS}/:visitId`,
    loadComponent: () =>
      import('visits-page').then((m) => m.VisitDetailContainer),
    canActivate: [authGuard],
    title: 'My visits',
  },
  {
    path: PATH.GALLERY,
    loadComponent: () =>
      import('bite-tribe/gallery').then((m) => m.GalleryContainer),
    canActivate: [authGuard],
    title: 'Gallery',
  },
  {
    path: PATH.LEADERBOARD,
    loadComponent: () =>
      import('bite-tribe/leaderboard').then((m) => m.LeaderboardContainer),
    canActivate: [authGuard],
    title: 'Leaderboard',
  },
  {
    path: PATH.LEADERBOARD_COUNTRIES,
    loadComponent: () =>
      import('bite-tribe/leaderboard').then(
        (m) => m.CountryLeaderboardContainer,
      ),
    canActivate: [authGuard],
    title: 'Country leaderboard',
  },
  {
    path: PATH.WEEKLY_BITES,
    loadComponent: () =>
      import('bite-tribe/home').then((m) => m.WeeklyBitesContainer),
    canActivate: [authGuard],
    title: 'Weekly Bites',
  },
  {
    path: PATH.YEAR_RECAP,
    loadComponent: () =>
      import('bite-tribe/year-recap').then((m) => m.YearRecapContainer),
    canActivate: [authGuard],
    title: 'Your year in Bites',
  },
  {
    path: PATH.NEW_BITE,
    loadComponent: () =>
      import('bite-tribe/bite').then((m) => m.CreateBiteContainer),
    canActivate: [authGuard, freshSessionGuard],
    title: 'New',
  },
  {
    path: `${PATH.BITE}/:biteId`,
    loadComponent: () =>
      import('bite-tribe/details').then((m) => m.DetailsContainer),
    title: biteTitleResolver,
    canActivate: [authGuard],
  },
  {
    path: `${PATH.BITE}/:biteId/edit`,
    loadComponent: () =>
      import('bite-tribe/bite').then((m) => m.EditBiteContainer),
    title: biteTitleResolver,
    canActivate: [authGuard],
  },
  {
    path: `${PATH.BITE}/:biteId/${PATH.RESTAURANT}/:restaurantId`,
    loadComponent: () =>
      import('bite-tribe/restaurant').then((m) => m.RestaurantContainer),
    canActivate: [authGuard],
  },
  {
    path: `${PATH.BITE}/:biteId/${PATH.RESTAURANT}/${PATH.PLACE}/:placeNameFromBite`,
    loadComponent: () =>
      import('bite-tribe/restaurant').then(
        (m) => m.UnverifiedRestaurantContainer,
      ),
    canActivate: [authGuard],
  },
  {
    path: `${PATH.BITE}/:biteId/${PATH.RESTAURANT}/:restaurantId/${PATH.MENU}/:menuId`,
    loadComponent: () => import('bite-tribe/menu').then((m) => m.MenuContainer),
    canActivate: [authGuard],
  },
  /**
   * A restaurant's page without a Bite in front of it (GitHub issue #2320),
   * for what is about the restaurant itself, such as a notification to its
   * owners. Its Bites are the ones near the restaurant's own position, and
   * its menu and Bites links stay off the Bite routes too.
   */
  {
    path: `${PATH.RESTAURANT}/:restaurantId`,
    loadComponent: () =>
      import('bite-tribe/restaurant').then((m) => m.RestaurantContainer),
    canActivate: [authGuard],
  },
  {
    path: `${PATH.RESTAURANT}/:restaurantId/${PATH.BITES}`,
    loadComponent: () =>
      import('bite-tribe/home').then((m) => m.RestaurantBitesContainer),
    title: 'Restaurant Bites',
    canActivate: [authGuard],
  },
  /**
   * A restaurant's menu, in the app, without a Bite in front of it
   * (GitHub issue #370).
   *
   * Every other way into a menu here comes from a Bite, so the route that
   * renders one has always carried a `:biteId` it does not read. A scanned
   * menu code carries a restaurant and nothing else, which is what these two
   * routes exist for: the first resolves the restaurant's menu and redirects
   * to the second, which is the address the NgRx menu pipeline is keyed on.
   *
   * Both carry `authGuard`, because this is the app's own menu page - the
   * chrome, and the button that turns a dish into a Bite. The reader with no
   * account has {@link PATH.PUBLIC_MENU} instead, and `publicMenuGuard` is
   * what sends a member here from there - once onboarding would let them in.
   */
  {
    path: `${PATH.RESTAURANT}/:restaurantId/${PATH.MENU}`,
    canActivate: [authGuard, restaurantMenuGuard],
    // Never rendered: the guard always answers with a redirect. Angular needs
    // a component all the same, and the menu page is the honest stand-in for
    // the one this route resolves to.
    loadComponent: () => import('bite-tribe/menu').then((m) => m.MenuContainer),
    title: 'Menu',
  },
  {
    path: `${PATH.RESTAURANT}/:restaurantId/${PATH.MENU}/:menuId`,
    loadComponent: () => import('bite-tribe/menu').then((m) => m.MenuContainer),
    canActivate: [authGuard],
    title: 'Menu',
  },
  {
    path: `${PATH.BITE}/:biteId/${PATH.RESTAURANT}/:restaurantId/${PATH.BITES}`,
    loadComponent: () =>
      import('bite-tribe/home').then((m) => m.RestaurantBitesContainer),
    title: 'Restaurant Bites',
    canActivate: [authGuard],
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('bite-tribe/settings').then((m) => m.SettingsContainer),
    title: 'Settings',
    canActivate: [authGuard],
  },
  {
    path: PATH.DELETE_ACCOUNT,
    loadComponent: () =>
      import('bite-tribe/delete-account').then(
        (m) => m.DeleteMyAccountContainer,
      ),
    title: 'Delete Account',
    canActivate: [authGuard],
  },
  {
    path: PATH.MY_BITES,
    loadComponent: () =>
      import('bite-tribe/home').then((m) => m.MyBitesContainer),
    title: 'My Bites',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_BITES}/map-view`,
    loadComponent: () =>
      import('bite-tribe/map').then((m) => m.MyBitesMapContainerComponent),
    title: 'My Bites',
    canActivate: [authGuard],
  },
  {
    path: PATH.YOUR_TRIBE,
    loadComponent: () =>
      import('bite-tribe/home').then((m) => m.YourTribeContainer),
    title: 'Your tribe',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.YOUR_TRIBE}/map-view`,
    loadComponent: () =>
      import('bite-tribe/map').then((m) => m.YourTribeMapContainerComponent),
    title: 'Your tribe',
    canActivate: [authGuard],
  },
  {
    path: PATH.MY_BUCKETLISTS,
    loadComponent: () =>
      import('bite-tribe/bucketlist').then(
        (m) => m.BucketlistsContainerComponent,
      ),
    title: 'My Bucketlists',
    canActivate: [authGuard],
  },
  {
    path: PATH.MY_TRIPS,
    loadComponent: () =>
      import('bite-tribe/trip').then((m) => m.TripsContainerComponent),
    title: 'My Trips',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_TRIPS}/:tripId`,
    loadComponent: () => import('bite-tribe/home').then((m) => m.TripContainer),
    title: 'Trip',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_TRIPS}/:tripId/map-view`,
    loadComponent: () =>
      import('bite-tribe/map').then((m) => m.TripMapContainerComponent),
    title: 'Trip',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_BUCKETLISTS}/:bucketlistId`,
    loadComponent: () =>
      import('bite-tribe/home').then((m) => m.BucketListContainer),
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_BUCKETLISTS}/:bucketlistId/edit`,
    loadComponent: () =>
      import('bite-tribe/bucketlist').then(
        (m) => m.EditBucketlistsContainerComponent,
      ),
    title: 'Edit Bucket List',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_BUCKETLISTS}/:bucketlistId/rate`,
    loadComponent: () =>
      import('bite-tribe/bucketlist').then(
        (m) => m.RateBucketlistContainerComponent,
      ),
    title: 'Rate Bite Trail',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_BUCKETLISTS}/:bucketlistId/${PATH.SPOT}/:placeId`,
    loadComponent: () =>
      import('bite-tribe/restaurant').then((m) => m.SpotPlaceContainer),
    title: spotTitleResolver,
    canActivate: [authGuard],
  },
  {
    // A spot that is a known restaurant opens the restaurant's page with the
    // spot's actions (issue #2506). Its `restaurantId` param is the one the
    // restaurant page reads, so the page loads as under `restaurant/:id`.
    path: `${PATH.MY_BUCKETLISTS}/:bucketlistId/${PATH.RESTAURANT}/:restaurantId`,
    loadComponent: () =>
      import('bite-tribe/restaurant').then((m) => m.SpotRestaurantContainer),
    title: 'Restaurant Bites',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.MY_BUCKETLISTS}/:bucketlistId/map-view`,
    loadComponent: () =>
      import('bite-tribe/map').then((m) => m.BucketListMapContainerComponent),
    canActivate: [authGuard],
  },
  {
    path: `${PATH.PROFILE}/:userId`,
    loadComponent: () =>
      import('bite-tribe/profile').then((m) => m.ProfileContainer),
    canActivate: [authGuard],
  },
  {
    path: PATH.MY_PROFILE,
    loadComponent: () =>
      import('bite-tribe/profile').then((m) => m.MyProfileContainer),
    title: 'My Profile',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.WORLD}/:userId`,
    loadComponent: () =>
      import('bite-tribe/profile').then((m) => m.WorldContainer),
    title: 'World',
    canActivate: [authGuard],
  },
  {
    path: PATH.EDIT_PROFILE,
    loadComponent: () =>
      import('bite-tribe/profile').then((m) => m.EditProfileContainer),
    title: 'Edit Profile',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.FOLLOWERS}/:userId/:type`,
    loadComponent: () =>
      import('bite-tribe/followers').then((m) => m.FollowersContainer),
    canActivate: [authGuard],
  },
  {
    // The own private profile's pending follow requests (issue #2165). The
    // signed-in user's own, so the route takes no user id.
    path: PATH.FOLLOW_REQUESTS,
    loadComponent: () =>
      import('bite-tribe/followers').then((m) => m.FollowRequestsContainer),
    title: 'Follow Requests',
    canActivate: [authGuard],
  },
  {
    path: PATH.ABOUT,
    loadComponent: () =>
      import('bite-tribe/about').then((m) => m.AboutContainerComponent),
    title: 'About',
    canActivate: [authGuard],
  },
  {
    path: PATH.MARKET_PLACE,
    loadComponent: () =>
      import('bite-tribe/market-place').then(
        (m) => m.MarketPlaceContainerComponent,
      ),
    title: 'Market Place',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.BITE_TRAIL}/:biteTrailId`,
    loadComponent: () =>
      import('bite-tribe/bite-trail').then(
        (m) => m.BiteTrailContainerComponent,
      ),
    title: 'Bite Trail',
    canActivate: [authGuard],
  },
  {
    path: `${PATH.BITE_TRAIL}/:biteTrailId/map-view`,
    loadComponent: () =>
      import('bite-tribe/map').then((m) => m.BiteTrailMapContainerComponent),
    canActivate: [authGuard],
  },
  {
    path: PATH.PRIVACY_POLICY,
    loadComponent: () =>
      import('bite-tribe/privacy-policy').then((m) => m.PrivacyPolicy),
    title: 'Privacy Policy',
  },
  /**
   * Where a scanned table QR code lands (GitHub issue #1101).
   *
   * **No auth guard, deliberately.** A guest at a table has no BiteTribe
   * account and may never want one, and the code printed on the table is a
   * `bitetribe.app` address - so a sign-in wall here would be a wall in front
   * of a restaurant's own menu. The screen signs them in anonymously when they
   * confirm the table, and `authGuard` does not accept an anonymous session, so
   * that identity opens nothing else.
   *
   * It therefore also sits outside `gateAuthenticatedRoutes`, which appends the
   * onboarding gate to every route carrying the auth guard: a guest who never
   * signed up must not be asked to finish an onboarding they never started.
   */
  {
    path: `${PATH.TABLE_SCAN}/:token`,
    loadComponent: () =>
      import('bite-tribe/table-session').then((m) => m.TableSession),
    title: 'Table',
  },
  /**
   * Ordering at a table, from the menu of the restaurant behind the code
   * (GitHub issue #1103).
   *
   * **No auth guard**, for the same reason as the scan screen it is reached
   * from: the guest is signed in anonymously when they confirm their table, and
   * `authGuard` does not accept an anonymous session - so a guard here would
   * lock out the only people the route exists for. It sits outside
   * `gateAuthenticatedRoutes` for the same reason.
   *
   * It loads from `bite-tribe/menu` rather than `bite-tribe/table-session`,
   * because the screen renders `bt-menu` and the Nx boundary rules refuse a
   * `type:feature` library depending on another one. A second copy of the menu
   * renderer is how two menus start disagreeing about what an unavailable dish
   * looks like.
   */
  {
    path: `${PATH.TABLE_SCAN}/:token/${PATH.TABLE_ORDER}`,
    loadComponent: () => import('bite-tribe/menu').then((m) => m.TableOrder),
    title: 'Order',
  },
  /**
   * A restaurant's menu, read without an account (GitHub issue #1102).
   *
   * **No auth guard**, for the reason issues #370 and #371 state outright: the
   * guest is reading a menu on a phone, with no download and no sign-up. Two
   * ways in reach it - a scanned table code at a restaurant that takes no
   * orders, and a link the restaurant published - and a restaurant that
   * publishes the second may have no floor plan and no printed codes at all.
   *
   * The parameter is {@link PUBLIC_MENU_RESTAURANT_PARAM} and not
   * `restaurantId`, which the NgRx router selector keys on: that name makes
   * `loadRestaurantById$` read `/restaurants/{id}` on arrival, and the rules
   * refuse that read to the very reader this route exists for.
   *
   * `publicMenuGuard` is not an auth guard and refuses nobody. Since
   * issue #370 a restaurant prints this address on a code of its own, so a
   * member with the app installed now scans their way here - and they are
   * handed the app's own menu page instead of the stranger's. Everybody else,
   * an anonymous table guest included, is let through to the page below - and
   * so is a member who has not finished onboarding, because the in-app page
   * would put the assistant in front of the menu (issue #1654).
   */
  {
    path: `${PATH.PUBLIC_MENU}/:${PUBLIC_MENU_RESTAURANT_PARAM}`,
    loadComponent: () => import('bite-tribe/menu').then((m) => m.PublicMenu),
    canActivate: [publicMenuGuard],
    title: 'Menu',
  },
  {
    path: PATH.SUPPORT,
    loadComponent: () => import('bite-tribe/support').then((m) => m.Support),
    title: 'Support',
  },
  {
    path: PATH.ACCOUNT_DELETION,
    loadComponent: () =>
      import('bite-tribe/delete-account').then((m) => m.DeleteAccount),
    title: 'Account Deletion',
  },
  {
    path: '',
    redirectTo: 'start',
    pathMatch: 'full',
  },
];

// The entry-gate guards must be imported statically (like every other route
// guard), but the assistant itself is lazy: it pulls in the profile image
// upload chain (image compression, cropper, EXIF), which must not sit in the
// initial bundle for a flow each user sees once.
const ONBOARDING_ROUTE: Route = {
  path: PATH.ONBOARDING,
  component: OnboardingContainerComponent,
  title: 'Onboarding',
  canActivate: [authGuard, onboardingCompletedGuard],
};

export const ROUTES: Routes = withUnknownRoute(
  withAuthRoutes([
    ...gateAuthenticatedRoutes(APP_ROUTES, authGuard),
    ONBOARDING_ROUTE,
  ]),
);
