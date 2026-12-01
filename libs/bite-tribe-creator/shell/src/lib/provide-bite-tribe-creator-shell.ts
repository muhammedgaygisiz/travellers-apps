import {
  PreloadAllModules,
  provideRouter,
  RouteReuseStrategy,
  withDisabledInitialNavigation,
  withPreloading,
} from '@angular/router';
import { ROUTES } from './routes';
import { IonicRouteStrategy } from '@ionic/angular';
import {
  AFTER_LOGIN_PAGE,
  AFTER_LOGOUT_PAGE,
  APP_TITLE,
  Environment,
  provideAppTitleStrategy,
  REQUIRED_ROLES,
} from 'utils';
import { provideBiteTribeStore } from 'bite-tribe/store';
import { EnvironmentProviders, Provider } from '@angular/core';

export const provideBiteTribeCreatorShell = (
  environment: Environment,
): (EnvironmentProviders | Provider)[] => [
  // Initial navigation is disabled so the shared App Check startup gate in
  // `provideFirestoreUtils` controls when routing begins (see the consumer
  // shell for the rationale).
  provideRouter(
    ROUTES,
    withPreloading(PreloadAllModules),
    withDisabledInitialNavigation(),
  ),
  {
    provide: RouteReuseStrategy,
    useClass: IonicRouteStrategy,
  },
  { provide: APP_TITLE, useValue: 'BiteTribe Creator' },
  // Every route sets the tab title, so "Login" does not outlive sign-in
  // (issue #1977).
  provideAppTitleStrategy('BiteTribe Creator'),
  // Sign-in refuses an account without the creator role (issue #2328), the
  // way the business and admin apps refuse theirs, and `firestore.rules`
  // refuses the same account a BiteTrail create.
  { provide: REQUIRED_ROLES, useValue: ['creator'] },
  { provide: AFTER_LOGOUT_PAGE, useValue: '/start' },
  { provide: AFTER_LOGIN_PAGE, useValue: '/bite-trails' },
  provideBiteTribeStore(environment),
];
