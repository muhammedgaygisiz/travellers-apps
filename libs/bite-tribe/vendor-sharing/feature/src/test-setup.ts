import { setupZonelessTestEnv } from '../../../../../tools/vitest/setup-env/zoneless';

setupZonelessTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});

URL.createObjectURL = vi.fn(() => 'blob:mock-url');
