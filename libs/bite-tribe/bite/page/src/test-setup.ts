import { setupZonelessTestEnv } from 'jest-preset-angular/setup-env/zoneless';
import 'leaflet';

setupZonelessTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});

URL.createObjectURL = jest.fn(() => 'blob:mock-url');
