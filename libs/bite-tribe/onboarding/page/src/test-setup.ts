import { setupZoneTestEnv } from '../../../../../tools/vitest/setup-env/zone';

// A no-op Worker stub so image-upload's compression/cropper deps load under jsdom.
/* eslint-disable @typescript-eslint/no-empty-function */
// Typed as unknown: the stub is not a DOM Worker, and jsdom has none to replace.
(globalThis as { Worker?: unknown }).Worker ??= class {
  postMessage(): void {}
  terminate(): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
};
/* eslint-enable @typescript-eslint/no-empty-function */

URL.createObjectURL ??= vi.fn(() => 'blob:mock');
URL.revokeObjectURL ??= vi.fn();
HTMLCanvasElement.prototype.getContext = vi.fn();

setupZoneTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});
