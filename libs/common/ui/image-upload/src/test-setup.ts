import { setupZoneTestEnv } from '../../../../../tools/vitest/setup-env/zone';

setupZoneTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});

URL.createObjectURL = vi.fn(() => 'blob:mock-url');
