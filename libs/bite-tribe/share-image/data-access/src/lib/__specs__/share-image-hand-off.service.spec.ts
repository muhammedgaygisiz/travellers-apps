import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { ToastService } from 'toast';
import { ShareImageDataAccessService } from '../share-image-data-access.service';
import {
  SaveImageDeniedError,
  ShareImageUnavailableError,
  ShareTargetUnavailableError,
} from '../share-image-errors';
import { ShareImageHandOffService } from '../share-image-hand-off.service';

const IMAGE = new Blob(['image'], { type: 'image/jpeg' });

describe(ShareImageHandOffService.name, () => {
  const dataAccess = {
    share: vi.fn(),
    save: vi.fn(),
    shareTo: vi.fn(),
    canShareTo: vi.fn(),
    canShareFiles: vi.fn(),
  };
  const present = vi.fn();
  const report = vi.fn();
  let service: ShareImageHandOffService;

  const toasts = (): unknown[] =>
    present.mock.calls.map(([toast]) => toast.messageKey);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: ShareImageDataAccessService, useValue: dataAccess },
        { provide: ToastService, useValue: { present } },
      ],
    });
    service = TestBed.inject(ShareImageHandOffService);
  });

  it('offers only the apps that are installed, in their order', async () => {
    dataAccess.canShareTo.mockImplementation(
      async (app: string) => app !== 'instagram-post',
    );
    dataAccess.canShareFiles.mockReturnValue(true);

    expect(await service.installedApps()).toEqual([
      'instagram-story',
      'facebook-story',
    ]);
    expect(service.canShareFiles()).toBe(true);
  });

  it('opens the app with the image and reports it', async () => {
    await service.openApp('instagram-story', IMAGE, 'a.jpg', report);

    expect(dataAccess.shareTo).toHaveBeenCalledWith(
      'instagram-story',
      IMAGE,
      'a.jpg',
    );
    expect(report.mock.calls).toEqual([[{ action: 'open_app' }]]);
    expect(dataAccess.share).not.toHaveBeenCalled();
  });

  it.each([
    [new SaveImageDeniedError(), 'permission_denied'],
    [new ShareTargetUnavailableError(), 'unavailable'],
    [new Error('broken'), 'failed'],
  ])('leaves the image to the share sheet after %s', async (error, failure) => {
    dataAccess.shareTo.mockRejectedValue(error);

    await service.openApp('facebook-story', IMAGE, 'a.jpg', report);

    expect(dataAccess.share).toHaveBeenCalledWith(IMAGE, 'a.jpg');
    expect(report.mock.calls).toEqual([
      [{ action: 'open_app', failure }],
      [{ action: 'share' }],
    ]);
  });

  it.each([
    [true, 'share-image-saved'],
    [false, 'share-image-downloaded'],
  ])('saves the image and says so (native: %s)', async (native, message) => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(native);

    await service.save(IMAGE, 'a.jpg', report);

    expect(dataAccess.save).toHaveBeenCalledWith(IMAGE, 'a.jpg');
    expect(report.mock.calls).toEqual([[{ action: 'save' }]]);
    expect(toasts()).toEqual([message]);
  });

  it.each([
    [
      new SaveImageDeniedError(),
      'permission_denied',
      'share-image-save-denied',
    ],
    [new Error('full'), 'failed', 'share-image-save-failed'],
  ])(
    'says why the image was not saved: %s',
    async (error, failure, message) => {
      dataAccess.save.mockRejectedValue(error);

      await service.save(IMAGE, 'a.jpg', report);

      expect(report.mock.calls).toEqual([[{ action: 'save', failure }]]);
      expect(toasts()).toEqual([message]);
    },
  );

  it.each([
    [new DOMException('closed', 'AbortError'), 'cancelled', []],
    [
      new ShareImageUnavailableError(),
      'unavailable',
      ['share-image-unavailable'],
    ],
    [new Error('broken'), 'failed', ['share-image-failed']],
  ])(
    'reports a share that did not happen: %s',
    async (error, failure, shown) => {
      dataAccess.share.mockRejectedValue(error);

      await service.share(IMAGE, 'a.jpg', report);

      expect(report.mock.calls).toEqual([[{ action: 'share', failure }]]);
      expect(toasts()).toEqual(shown);
    },
  );
});
