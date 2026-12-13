import { Routes } from '@angular/router';
import { withAuthRoutes } from 'auth';
import {
  authGuard,
  documentOwnerGuard,
  roleGuard,
  startGuard,
} from 'ta-firestore';
import { restaurantAccessGuard } from './restaurant-access.guard';
import { staffEntryGuard } from './staff-entry.guard';
import { staffRestaurantIdOf } from './restaurant-staff-association';

/**
 * The second half of the ownership boundary, and the half a link cannot dodge.
 *
 * The dashboard lists only the restaurants assigned to the account, so a
 * restaurant it does not hold is already unreachable by clicking. That is not
 * the same as being refused: the id is in the URL, links get shared, and a
 * revocation leaves an account with a bookmark to a page it may no longer
 * open. So every route that edits a restaurant - the restaurant itself, its
 * menu, its staff and its floor plan - checks the assignment rather than
 * trusting the list that led here (issue #1079).
 *
 * The menu route is checked against its `restaurantId` too. A menu document
 * carries no owner; the restaurant does, and it is the restaurant's `menuId`
 * that says which menu belongs to it, which is the same shape issue #1078's
 * rules use for a menu write.
 */
const ownedRestaurantGuard = documentOwnerGuard({
  collection: 'restaurants',
  paramName: 'restaurantId',
  ownerSetField: 'ownerUserIds',
  refusalMessageKey: 'restaurant-not-assigned-to-account',
  redirectTo: '/restaurants',
  // A staff account is refused every owner route, and `/restaurants` would
  // tell it to ask support for restaurants: it goes back to the tables of the
  // one it works at instead, told the page is the owner's (issue #2232).
  refusalFor: async (uid) => {
    const restaurantId = await staffRestaurantIdOf(uid);

    return restaurantId
      ? {
          redirectTo: `/restaurant/${restaurantId}/tables`,
          refusalMessageKey: 'owner-only-page',
        }
      : undefined;
  },
});

/**
 * Every authenticated route carries the same two guards, and the ones that
 * edit one restaurant carry `ownedRestaurantGuard` on top.
 *
 * `authGuard` establishes that someone is signed in;
 * `roleGuard('business', 'staff')` establishes that the account was granted
 * business access by an operator, or was put on a restaurant as staff. The two
 * are alternatives, not a hierarchy: a staff account holds `staff` and *not*
 * `business`, so naming only `business` here would sign it out at the door
 * (issue #1075). What a staff account may then *do* is narrower: issue #1078's
 * rules decide what it may write, and `ownedRestaurantGuard` above decides
 * which restaurant it may open at all.
 *
 * Until issue #1469 only the first existed, which meant any BiteTribe account
 * could open this app and run the operational migrations in it. Those
 * migrations, restaurant-candidate verification and the unmatched Bite places
 * left for the admin app with issue #1473, so what is behind this gate is now
 * only what a restaurant does to its own data.
 *
 * The gate is hard and there is no backfill: an account that could sign in
 * before the role existed cannot sign in now unless it has been granted the
 * role through the admin app. That is the intended behaviour, not an
 * oversight - see the rollout decision on the issue.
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
      path: 'start',
      loadComponent: () =>
        import('bite-tribe-business/start').then((m) => m.Start),
      canActivate: [startGuard],
    },
    /**
     * Where a sign-in lands, and where a staff account does not stay
     * (issue #1097).
     *
     * `AFTER_LOGIN_PAGE` is one string for the whole app, and this page is the
     * owner's: it lists restaurants by `Restaurant.ownerUserIds`, which never name a
     * staff account. `staffEntryGuard` reads the association and sends
     * such an account to the room it works in before this component is ever
     * constructed, so the live view is one step after sign-in rather than a URL
     * a waiter has to be told.
     *
     * Third guard rather than a replacement for the second: the role gate still
     * decides who may be here, and this only decides where "here" is worth being
     * for one kind of account. An owner has no association and falls through.
     */
    {
      path: 'dashboard',
      title: 'Dashboard',
      loadComponent: () =>
        import('bite-tribe-business/dashboard').then(
          (m) => m.DashboardContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        staffEntryGuard(),
      ],
    },
    {
      path: 'restaurants',
      title: 'Restaurants',
      loadComponent: () =>
        import('bite-tribe-business/dashboard').then(
          (m) => m.RestaurantsContainer,
        ),
      canActivate: [authGuard, roleGuard('business', 'staff')],
    },
    {
      path: 'restaurant/:restaurantId',
      title: 'Restaurant',
      loadComponent: () =>
        import('bite-tribe-business/restaurant').then(
          (m) => m.RestaurantOverviewContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    /**
     * One section of the restaurant at a time (GitHub issue #2183): the
     * overview above lists them, and each setup checklist item opens its own.
     * The same guards, because it edits the same restaurant.
     */
    {
      path: 'restaurant/:restaurantId/edit/:section',
      title: 'Restaurant',
      loadComponent: () =>
        import('bite-tribe-business/restaurant').then(
          (m) => m.EditRestaurantContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    /**
     * Managing staff is the **owner's** route, not the restaurant's.
     *
     * `ownedRestaurantGuard` checks `Restaurant.ownerUserIds`, which never name a
     * staff account, so a staff account cannot reach the page that would
     * let it add more staff — and the callables behind it refuse the same
     * account for the same reason (issue #1537). The guard is what makes that
     * true of a shared or bookmarked URL as well as of the links.
     */
    {
      path: 'restaurant/:restaurantId/staff',
      title: 'Staff',
      loadComponent: () =>
        import('bite-tribe-business/staff').then(
          (m) => m.RestaurantStaffContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    /**
     * The floor plan is the **owner's** route too.
     *
     * [[Floor Plan]] gives staff a read of the *published* plan and no write, and
     * this route is neither: it is the editor, which writes a draft as the owner
     * arranges and publishes it when they say so. Issue #1088 opened the staff
     * read in `firestore.rules` once there was a published state to open it to,
     * and deliberately left this gate alone - the surface staff get is the live
     * view of issue #1093, not the editor at a different permission.
     * `ownedRestaurantGuard` checks `Restaurant.ownerUserIds`, which never name a
     * staff account, and the rules refuse a draft write from the same
     * account for the same reason (issue #1082).
     */
    {
      path: 'restaurant/:restaurantId/floor-plan',
      title: 'Floor plan',
      loadComponent: () =>
        import('bite-tribe-business/floor-plan').then(
          (m) => m.FloorPlanContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    /**
     * The live room, and the first route in this app a **staff** account was
     * meant to reach (issue #1093). The order queue below is the second.
     *
     * Not `ownedRestaurantGuard`, which checks `Restaurant.ownerUserIds` and would
     * therefore refuse every account this page exists for.
     * `restaurantAccessGuard` admits the owner and the staff of the one
     * restaurant, which is the two halves of `worksAt()` in `firestore.rules`, so
     * the gate and the rules agree about who may look at a room.
     *
     * It sits beside the floor plan rather than under it because it is not part
     * of it: the editor writes a draft of a plan, this reads the published one
     * and never writes it, and the two are opened by different people at
     * different times of day.
     */
    {
      path: 'restaurant/:restaurantId/tables',
      title: 'Tables',
      loadComponent: () =>
        import('bite-tribe-business/table-management').then(
          (m) => m.TablePlanContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        restaurantAccessGuard('/restaurants'),
      ],
    },
    /**
     * The incoming order queue, beside the room rather than inside it
     * (issue #1105).
     *
     * The same gate as the live view and for the same reason: `restaurantAccessGuard`
     * admits the owner **or** the staff of this one restaurant, which is the two
     * halves of `worksAt()` in `firestore.rules` - and the collection-group rule
     * the queue's query is admitted by reads the same `readsFloorPlan`. A queue
     * behind `ownedRestaurantGuard` would have been a pass no chef could open.
     *
     * A route of its own rather than a panel on the plan, because a pass and a
     * host stand are two places: the plan is geometry read from across a room and
     * a ticket is a list of dishes read at arm's length, and the tablet clamped
     * by the grill wants one of them on screen all evening. The room stays the
     * primary screen - it carries the per-table order count and the link here.
     */
    {
      path: 'restaurant/:restaurantId/orders',
      title: 'Orders',
      loadComponent: () =>
        import('bite-tribe-business/table-management').then(
          (m) => m.OrderQueueContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        restaurantAccessGuard('/restaurants'),
      ],
    },
    /**
     * The printable table codes, under the floor plan and behind the same gate
     * (issue #1087).
     *
     * A route of its own rather than a dialog inside the editor, for two
     * reasons. A print stylesheet can strip the app's chrome off a page it owns
     * and cannot reliably do it through an overlay's stacking and scroll
     * container. And a sticker that was scraped off table 12 is reprinted months
     * after the plan was last edited, by an owner who wants the sheet rather
     * than the editor — so it is a place that can be bookmarked and returned to.
     */
    {
      path: 'restaurant/:restaurantId/floor-plan/qr-codes',
      title: 'Table QR codes',
      loadComponent: () =>
        import('bite-tribe-business/floor-plan').then(
          (m) => m.TableQrSheetsContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    /**
     * Guest Bites (GitHub issue #2216): the restaurant's Bites that are linked
     * to no dish yet. Under the menu, because linking is about the menu's
     * dishes and the route's `menuId` is what loads them. The owner's route,
     * like the menu editor; `linkBiteToMenuItem` checks the ownership again.
     */
    {
      path: 'restaurant/:restaurantId/menu/:menuId/guest-bites',
      title: 'Guest Bites',
      loadComponent: () =>
        import('bite-tribe-business/edit-menu').then(
          (m) => m.GuestBitesContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    /**
     * Guest Bites of a mobile vendor without a menu (GitHub issue #2479): only
     * the Bites naming it, which need no menu. The page leaves out the dish
     * linking.
     */
    {
      path: 'restaurant/:restaurantId/guest-bites',
      title: 'Guest Bites',
      loadComponent: () =>
        import('bite-tribe-business/edit-menu').then(
          (m) => m.GuestBitesContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    {
      path: 'restaurant/:restaurantId/menu/:menuId',
      title: 'Menu',
      loadComponent: () =>
        import('bite-tribe-business/edit-menu').then(
          (m) => m.EditMenuContainer,
        ),
      canActivate: [
        authGuard,
        roleGuard('business', 'staff'),
        ownedRestaurantGuard,
      ],
    },
    {
      path: '',
      redirectTo: 'start',
      pathMatch: 'full',
    },
  ],
  // Business and staff access is granted to an account that already exists,
  // never self-served: accounts are made in the BiteTribe app. A registration
  // page here would create accounts the very next sign-in refuses, as in the
  // admin app (issue #2330). Dropping the route also removes the login page's
  // Sign Up button, which reads its answer off the router.
  { registration: false },
);
