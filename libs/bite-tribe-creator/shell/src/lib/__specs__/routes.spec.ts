import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Route,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { Store } from '@ngrx/store';
import { authGuard, AuthService, startGuard } from 'ta-firestore';
import { BiteTribeRole } from 'utils';
import { ROUTES } from '../routes';
import type { Mock } from 'vitest';

/**
 * Written over the whole route table rather than over a list of known paths,
 * so a route added later with a role guard - or without the auth guard - fails
 * here rather than shipping (issue #2130).
 */
// No `registration`: accounts are made in the BiteTribe app (issue #2330).
const UNGATED_PATHS = ['login', 'forgot-password', ''];

describe('creator ROUTES', () => {
  // Creating a BiteTrail takes the creator role (issue #2328), which is also
  // what `firestore.rules` admits: every authenticated route carries the
  // sign-in guard and then the role guard, and nothing else.
  it('gates every authenticated route on sign-in and the creator role', () => {
    const authenticated = ROUTES.filter((route) => route.canActivate).filter(
      (route) => route.path !== 'start',
    );

    expect(authenticated.length).toBeGreaterThan(0);
    for (const route of authenticated) {
      expect(route.canActivate).toHaveLength(2);
      expect(route.canActivate?.[0]).toBe(authGuard);
    }
  });

  it('leaves only the entry and auth routes ungated', () => {
    const open = ROUTES.filter((route) => !route.canActivate).map(
      (route) => route.path,
    );

    expect(open.sort()).toEqual([...UNGATED_PATHS].sort());
  });

  it('sends a signed-in account from the start page and nobody else', () => {
    const start = ROUTES.find((route) => route.path === 'start');

    expect(start?.canActivate).toEqual([startGuard]);
  });

  it('sends the root at the account’s BiteTrails', () => {
    const root = ROUTES.find((route) => route.path === '');

    expect(root?.redirectTo).toBe('bite-trails');
  });

  it('routes the BiteTrail list, its create page and its edit page', () => {
    expect(ROUTES.map((route) => route.path)).toEqual(
      expect.arrayContaining([
        'bite-trails',
        'create-bite-trail',
        'edit-bite-trail/:biteTrailId',
      ]),
    );
  });

  // Every lazy route names its component as a string on the imported module,
  // so a renamed export type-checks and then resolves to `undefined` at
  // runtime, as a blank page. Resolving them here is what catches it.
  describe('lazy routes', () => {
    const lazyRoutes = ROUTES.filter((route) => route.loadComponent);

    // The creator role is granted to an existing account, so the page that
    // would create one must not exist (issue #2330).
    it('registers no registration route', () => {
      expect(ROUTES.map((route) => route.path)).not.toContain('registration');
    });

    it('has lazy routes to check', () => {
      expect(lazyRoutes.length).toBeGreaterThan(0);
    });

    it.each(lazyRoutes.map((route) => [route.path, route] as const))(
      'resolves the component for %s',
      async (_path, route: Route) => {
        const component = await route.loadComponent?.();

        expect(component).toBeDefined();
      },
    );
  });

  /** Every page names itself in the tab (GitHub issue #1977). */
  it('gives every routed page a title', () => {
    const untitled = ROUTES.filter(
      (route) =>
        !route.redirectTo &&
        route.path !== 'start' &&
        route.path !== '**' &&
        !route.title,
    ).map((route) => route.path);

    expect(untitled).toEqual([]);
  });

  /**
   * The role guard is a closure, so the route table cannot say which role it
   * admits. These run it, on every gated route (issue #2328).
   */
  describe('which roles the gate admits', () => {
    let held: BiteTribeRole[];
    let endRejectedSession: Mock;

    const gated = (): Route[] =>
      ROUTES.filter((route) => route.canActivate?.[0] === authGuard);

    const runAll = (): Promise<(boolean | UrlTree)[]> =>
      Promise.all(
        gated().map((route) =>
          TestBed.runInInjectionContext(
            () =>
              (route.canActivate?.[1] as CanActivateFn)(
                {} as ActivatedRouteSnapshot,
                { url: `/${route.path}` } as RouterStateSnapshot,
              ) as Promise<boolean | UrlTree>,
          ),
        ),
      );

    beforeEach(() => {
      held = [];
      endRejectedSession = vi.fn(async () => undefined);

      TestBed.configureTestingModule({
        providers: [
          {
            provide: AuthService,
            useValue: {
              getUser: (): { uid: string } => ({ uid: 'user-1' }),
              whenAuthStateRestored: (): Promise<void> => Promise.resolve(),
              hasAnyRole: async (
                roles: readonly BiteTribeRole[],
              ): Promise<boolean> => roles.some((role) => held.includes(role)),
              endRejectedSession,
            },
          },
          {
            provide: Router,
            useValue: {
              parseUrl: (url: string): UrlTree =>
                ({ url }) as unknown as UrlTree,
            },
          },
          { provide: Store, useValue: { dispatch: vi.fn() } },
        ],
      });
    });

    it('admits a creator on every gated route', async () => {
      held = ['creator'];

      expect(gated().length).toBeGreaterThan(1);
      expect(await runAll()).toEqual(gated().map(() => true));
    });

    it('admits a restaurant owner who is also a creator', async () => {
      held = ['business', 'creator'];

      expect(await runAll()).toEqual(gated().map(() => true));
    });

    // `business` used to be enough to make a BiteTrail, in the business app.
    // It is not a creator grant.
    for (const roles of [[], ['business'], ['admin'], ['staff']] as const) {
      it(`refuses an account holding ${roles.join(' and ') || 'no role'}`, async () => {
        held = [...roles];

        expect(await runAll()).toEqual(gated().map(() => ({ url: '/login' })));
        expect(endRejectedSession).toHaveBeenCalled();
      });
    }
  });
});
