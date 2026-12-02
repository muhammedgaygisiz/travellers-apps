import { Routes } from '@angular/router';
import { withAuthRoutes } from 'auth';
import { authGuard, roleGuard, startGuard } from 'ta-firestore';
import { PATH } from 'utils';

/**
 * Every authenticated route carries both guards.
 *
 * `authGuard` establishes that someone is signed in and keeps the requested
 * URL alive across a cold load; `roleGuard('admin')` establishes that it is an
 * operator. They are not redundant and one does not imply the other: Angular
 * activates a route's guards concurrently rather than in sequence, so
 * `roleGuard` re-answers the session question itself and the pair simply agree
 * on the outcome (issue #1469).
 *
 * `start` and the auth routes stay ungated: they are where a visitor who fails
 * those checks is sent. `start` carries `startGuard` alone, which sends a
 * signed-in account on to the dashboard (issue #2305) and lets everybody else
 * through.
 *
 * Sign-in itself refuses an account without the role, so these guards are the
 * backstop for a restored session or a revoked role rather than the primary
 * gate. A rejected account is signed out and returned to the login page with a
 * generic failure — never told which role it lacks.
 */
export const ROUTES: Routes = withAuthRoutes(
  [
    {
      path: PATH.START,
      loadComponent: () =>
        import('bite-tribe-admin/start').then((m) => m.AdminStart),
      canActivate: [startGuard],
    },
    {
      path: 'dashboard',
      title: 'Dashboard',
      loadComponent: () =>
        import('bite-tribe-admin/dashboard').then((m) => m.AdminDashboard),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'user-management',
      title: 'User management',
      loadComponent: () =>
        import('bite-tribe-admin/user-management').then(
          (m) => m.UserManagementContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'bite-search',
      title: 'Bite search',
      loadComponent: () =>
        import('bite-tribe-admin/bites').then((m) => m.BiteSearchContainer),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'bite-reports',
      title: 'Reported Bites',
      loadComponent: () =>
        import('bite-tribe-admin/bites').then((m) => m.BiteReportsContainer),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'profile-reports',
      title: 'Reported profiles',
      loadComponent: () =>
        import('bite-tribe-admin/bites').then((m) => m.ProfileReportsContainer),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'review-reports',
      title: 'Reported reviews',
      loadComponent: () =>
        import('bite-tribe-admin/bites').then((m) => m.ReviewReportsContainer),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'landing-pages',
      title: 'City pages',
      loadComponent: () =>
        import('bite-tribe-admin/landing-pages').then(
          (m) => m.LandingPagesContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'blog-posts',
      title: 'Blog posts',
      loadComponent: () =>
        import('bite-tribe-admin/blog-posts').then((m) => m.BlogPostsContainer),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'restaurant-candidates',
      title: 'Restaurant candidates',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.RestaurantCandidatesContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'table-sessions',
      title: 'Table sessions',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.TableSessionsContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'restaurant-ownership',
      title: 'Restaurant ownership',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.RestaurantOwnershipContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'restaurant-photos',
      title: 'Restaurant photos',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.RestaurantPhotosContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'dietary-label-approvals',
      title: 'Dietary label approvals',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.DietaryLabelApprovalsContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'dietary-label-removals',
      title: 'Removed dietary labels',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.DietaryLabelRemovalsContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'bite-places',
      title: 'Bite places',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.BitePlacesContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'new-restaurant',
      title: 'New restaurant',
      loadComponent: () =>
        import('bite-tribe-admin/restaurants').then(
          (m) => m.NewRestaurantContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'new-version-notification',
      title: 'New version notification',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.NewVersionNotificationContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'review-timestamps-backfill',
      title: 'Review timestamps backfill',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.ReviewTimestampsBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'menu-item-ids-backfill',
      title: 'Menu item ids backfill',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.MenuItemIdsBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'restaurant-owner-ids-migration',
      title: 'Restaurant owner ids migration',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.RestaurantOwnerIdsMigrationContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'bite-image-status-backfill',
      title: 'Bite image status backfill',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.BiteImageStatusBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'bite-countries-rebuild',
      title: 'Bite countries',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.BiteCountriesRebuildContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'follower-acceptance-backfill',
      title: 'Follower acceptance backfill',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.FollowerAcceptanceBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'dietary-disputes-only-migration',
      title: 'Dietary disputes only',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.DietaryDisputesOnlyMigrationContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'image-moderation-backfill',
      title: 'Stored photo check',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.ImageModerationBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'timeline-backfill',
      title: 'Timeline backfill',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.TimelineBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'menu-item-stats-recompute',
      title: 'Menu item Bite stats',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.MenuItemStatsRecomputeContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'bite-address-backfill',
      title: 'Bite address backfill',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.BiteAddressBackfillContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'restaurant-clustering',
      title: 'Restaurant clustering',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.RestaurantClusteringContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'image-migration',
      title: 'Image migration',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.ImageMigrationContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: 'geohash-migration',
      title: 'Geohash migration',
      loadComponent: () =>
        import('bite-tribe-admin/migrations').then(
          (m) => m.GeohashMigrationContainer,
        ),
      canActivate: [authGuard, roleGuard('admin')],
    },
    {
      path: '',
      redirectTo: 'dashboard',
      pathMatch: 'full',
    },
  ],
  // Operator accounts are granted, never self-served. A registration page here
  // would create accounts that the very next sign-in refuses, and it rendered
  // with the consumer app's translation keys because the admin locale never
  // carried them. Dropping the route also removes the login page's Sign Up
  // button, which reads its answer off the router.
  { registration: false },
);
