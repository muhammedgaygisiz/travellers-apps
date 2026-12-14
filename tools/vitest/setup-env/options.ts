import { ErrorHandler } from '@angular/core';

/**
 * The options `jest-preset-angular`'s setup functions took, so each project's
 * `src/test-setup.ts` keeps its call unchanged apart from the import (#2507).
 */
export type TestEnvOptions = {
  errorOnUnknownElements?: boolean;
  errorOnUnknownProperties?: boolean;
  teardown?: { destroyAfterEach: boolean };
};

/**
 * `jest-preset-angular`'s zoneless environment rethrew every error that
 * reached Angular's ErrorHandler, so an error thrown while a component renders
 * failed the test instead of only being logged. Kept, so no test gets more
 * lenient with the runner.
 */
export const rethrowingErrorHandler = {
  provide: ErrorHandler,
  useValue: {
    handleError: (error: unknown): never => {
      throw error;
    },
  },
};
