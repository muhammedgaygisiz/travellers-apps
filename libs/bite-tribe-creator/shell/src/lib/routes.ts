import { Routes } from '@angular/router';
import { withAuthRoutes } from 'auth';
import { authGuard, roleGuard, startGuard } from 'ta-firestore';
import { PATH } from 'utils';

/**
 * The Bite Creator app: where a BiteTribe account makes its BiteTrails
 * (issue #2130).
 *
 * Every authenticated route carries `authGuard` and `roleGuard('creator')`
 * (issue #2328). Sign-in refuses an account without the role through the
 * shell's `REQUIRED_ROLES`, the guard refuses a session whose role was revoked
 * since, and `firestore.rules` refuses such an account a BiteTrail create, so
 * the app and the rules admit the same accounts.
 *
 * `start` and the auth routes stay ungated: they are where a signed-out
 * visitor is sent. `start` carries `startGuard`, which sends a signed-in
 * account on to its BiteTrails. Registration stays, as in the business app:
 * an Operator grants the role to an account that already exists.
 */
/** Built once, so every route carries the same guard instance. */
const CREATOR = roleGuard('creator');

export const ROUTES: Routes = withAuthRoutes(
  [
    {
      path: PATH.START,
      loadComponent: () =>
        import('bite-tribe-creator/start').then((m) => m.CreatorStart),
      canActivate: [startGuard],
    },
    {
      path: 'bite-trails',
      title: 'BiteTrails',
      loadComponent: () =>
        import('bite-tribe-creator/bite-trails').then(
          (m) => m.BiteTrailsContainer,
        ),
      canActivate: [authGuard, CREATOR],
    },
    {
      path: 'create-bite-trail',
      title: 'New BiteTrail',
      loadComponent: () =>
        import('bite-tribe-creator/create-bite-trail').then(
          (m) => m.CreateBiteTrailContainer,
        ),
      canActivate: [authGuard, CREATOR],
    },
    {
      path: 'edit-bite-trail/:biteTrailId',
      title: 'Edit BiteTrail',
      loadComponent: () =>
        import('bite-tribe-creator/create-bite-trail').then(
          (m) => m.EditBiteTrailContainer,
        ),
      canActivate: [authGuard, CREATOR],
    },
    // The creator's blog posts (epic #2393, issue #2394). `blog/new` is
    // listed before `blog/:postId`, or the router would read "new" as a post.
    {
      path: 'blog',
      title: 'Blog',
      loadComponent: () =>
        import('bite-tribe-creator/blog').then((m) => m.BlogPostsContainer),
      canActivate: [authGuard, CREATOR],
    },
    {
      path: 'blog/new',
      title: 'New post',
      loadComponent: () =>
        import('bite-tribe-creator/blog').then((m) => m.NewBlogPostContainer),
      canActivate: [authGuard, CREATOR],
    },
    {
      path: 'blog/:postId',
      title: 'Edit post',
      loadComponent: () =>
        import('bite-tribe-creator/blog').then((m) => m.BlogEditorContainer),
      canActivate: [authGuard, CREATOR],
    },
    {
      path: '',
      redirectTo: 'bite-trails',
      pathMatch: 'full',
    },
  ],
  // The creator role is granted to an account that already exists, never
  // self-served: accounts are made in the BiteTribe app (issue #2330). Dropping
  // the route also removes the login page's Sign Up button.
  { registration: false },
);
