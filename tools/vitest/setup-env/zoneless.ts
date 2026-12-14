import '@angular/compiler';
import '@analogjs/vitest-angular/setup-snapshots';
import { setupTestBed } from '@analogjs/vitest-angular/setup-testbed';
import { rethrowingErrorHandler, type TestEnvOptions } from './options';

export const setupZonelessTestEnv = (options: TestEnvOptions = {}): void =>
  setupTestBed({
    ...options,
    zoneless: true,
    providers: [rethrowingErrorHandler],
  });
