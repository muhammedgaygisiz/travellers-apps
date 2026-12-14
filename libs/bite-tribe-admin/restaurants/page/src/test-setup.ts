import { setupZonelessTestEnv } from '../../../../../tools/vitest/setup-env/zoneless';

setupZonelessTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});

// `ngx-image-cropper`, reached through `image-upload` on the new-restaurant
// form, touches this at module scope and jsdom does not ship it.
URL.createObjectURL = vi.fn(() => 'blob:mock-url');
