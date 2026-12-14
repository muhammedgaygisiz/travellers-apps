import '@angular/compiler';
import '@analogjs/vitest-angular/setup-zone';
import { setupTestBed } from '@analogjs/vitest-angular/setup-testbed';
import type { TestEnvOptions } from './options';

/**
 * For the few projects whose tests still need zone.js, such as `fakeAsync`.
 * `jest-preset-angular`'s zone environment kept Angular's own ErrorHandler, and
 * so does this one.
 */
export const setupZoneTestEnv = (options: TestEnvOptions = {}): void =>
  setupTestBed({ ...options, zoneless: false });
