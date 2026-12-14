import { setupZonelessTestEnv } from '../../../../../tools/vitest/setup-env/zoneless';
import 'leaflet';

setupZonelessTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});

URL.createObjectURL = vi.fn(() => 'blob:mock-url');
