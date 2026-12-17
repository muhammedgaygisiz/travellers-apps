import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ShareImageDataAccessService } from '../share-image-data-access.service';
import {
  SaveImageDeniedError,
  ShareImageUnavailableError,
  ShareTargetUnavailableError,
} from '../share-image-errors';
import type { Mock } from 'vitest';

vi.mock('bite-tribe/api', () => ({
  toBase64: vi.fn().mockResolvedValue('BASE64'),
}));

// The wrappers' local save plugin (issue #1732) and social share plugin
// (issue #1730). Both are registered as their modules are imported, which is
// before this file's own declarations run, so the mocks live inside the
// factory and are read back through the mocked module.
vi.mock('@capacitor/core', async () => {
  const actual =
    await vi.importActual<typeof import('@capacitor/core')>('@capacitor/core');
  const saveImage = { saveToPhotos: vi.fn() };
  const socialShare = {
    canShareTo: vi.fn(),
    shareToInstagramStory: vi.fn(),
    shareToFacebookStory: vi.fn(),
    shareToInstagramFeed: vi.fn(),
  };
  const local: Record<string, unknown> = {
    SaveImage: saveImage,
    SocialShare: socialShare,
  };

  return {
    ...actual,
    __saveImage: saveImage,
    __socialShare: socialShare,
    registerPlugin: (name: string, implementations?: unknown): unknown =>
      local[name] ?? actual.registerPlugin(name, implementations),
  };
});

const { __saveImage: mockSaveImage, __socialShare: mockSocialShare } =
  (await import('@capacitor/core')) as unknown as {
    __saveImage: { saveToPhotos: Mock };
    __socialShare: Record<
      | 'canShareTo'
      | 'shareToInstagramStory'
      | 'shareToFacebookStory'
      | 'shareToInstagramFeed',
      Mock
    >;
  };
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Filesystem: {
    writeFile: vi.fn().mockResolvedValue({ uri: 'file:///cache/image.jpg' }),
  },
}));

const FILE = 'bitetribe-bite-1.jpg';

describe(ShareImageDataAccessService.name, () => {
  let service: ShareImageDataAccessService;

  beforeEach(() => {
    service = TestBed.inject(ShareImageDataAccessService);
  });

  /** The composed share image (UC-SBS, issue #1726). */
  describe('share', () => {
    const image = new Blob(['jpeg'], { type: 'image/jpeg' });

    afterEach(() => vi.restoreAllMocks());

    it('writes the image to the cache and shares the file on a device', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      const shareSpy = vi.spyOn(Share, 'share').mockResolvedValue({});

      await service.share(image, FILE);

      expect(Filesystem.writeFile).toHaveBeenCalledWith({
        path: 'share-image/bitetribe-bite-1.jpg',
        data: 'BASE64',
        directory: 'CACHE',
        recursive: true,
      });
      expect(shareSpy).toHaveBeenCalledWith({
        files: ['file:///cache/image.jpg'],
      });
    });

    it('shares the file through the Web Share API in a browser', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      const share = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { canShare: () => true, share });

      await service.share(image, FILE);

      const [{ files }] = share.mock.calls[0];
      expect(files[0].name).toBe('bitetribe-bite-1.jpg');
      expect(files[0].type).toBe('image/jpeg');
    });

    it('refuses in a browser that cannot share files', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      Object.assign(navigator, { canShare: () => false });

      await expect(service.share(image, FILE)).rejects.toBeInstanceOf(
        ShareImageUnavailableError,
      );
    });

    it('refuses in a browser without the Web Share API', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      Object.assign(navigator, { canShare: undefined });

      await expect(service.share(image, FILE)).rejects.toBeInstanceOf(
        ShareImageUnavailableError,
      );
    });
  });

  /** Saving the composed share image (UC-SBS R-12, R-27, issue #1732). */
  describe('save', () => {
    const image = new Blob(['jpeg'], { type: 'image/jpeg' });

    afterEach(() => {
      vi.restoreAllMocks();
      mockSaveImage.saveToPhotos.mockReset();
    });

    it('writes the image to the cache and saves that file to Photos on a device', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      mockSaveImage.saveToPhotos.mockResolvedValue(undefined);

      await service.save(image, FILE);

      expect(Filesystem.writeFile).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'share-image/bitetribe-bite-1.jpg' }),
      );
      expect(mockSaveImage.saveToPhotos).toHaveBeenCalledWith({
        path: 'file:///cache/image.jpg',
      });
    });

    it('says so when the user refused to let the app add photos', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      mockSaveImage.saveToPhotos.mockRejectedValue(
        Object.assign(new Error('denied'), { code: 'permission-denied' }),
      );

      await expect(service.save(image, FILE)).rejects.toBeInstanceOf(
        SaveImageDeniedError,
      );
    });

    it('passes any other failure on', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      mockSaveImage.saveToPhotos.mockRejectedValue(new Error('disk full'));

      await expect(service.save(image, FILE)).rejects.toThrow('disk full');
    });

    it('passes on a rejection that carries nothing', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      mockSaveImage.saveToPhotos.mockRejectedValue(undefined);

      await expect(service.save(image, FILE)).rejects.toBeUndefined();
    });

    it('downloads the image in a browser', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      const createObjectURL = vi.fn().mockReturnValue('blob:share-image');
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
      const clicked: HTMLAnchorElement[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
        function (this: HTMLAnchorElement) {
          clicked.push(this);
        },
      );

      await service.save(image, FILE);

      expect(createObjectURL).toHaveBeenCalledWith(image);
      expect(clicked).toHaveLength(1);
      expect(clicked[0].download).toBe('bitetribe-bite-1.jpg');
      expect(clicked[0].getAttribute('href')).toBe('blob:share-image');
      expect(mockSaveImage.saveToPhotos).not.toHaveBeenCalled();
    });
  });

  describe('canShareTo', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      mockSocialShare.canShareTo.mockReset();
    });

    it.each([true, false])(
      'asks the native plugin on a device (installed: %s)',
      async (available) => {
        vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
        mockSocialShare.canShareTo.mockResolvedValue({ available });

        await expect(service.canShareTo('facebook-story')).resolves.toBe(
          available,
        );
        expect(mockSocialShare.canShareTo).toHaveBeenCalledWith({
          target: 'facebook-story',
        });
      },
    );

    it('reads a failed check as not installed', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      mockSocialShare.canShareTo.mockRejectedValue(
        new Error('not implemented'),
      );

      await expect(service.canShareTo('instagram-story')).resolves.toBe(false);
    });

    it('offers no app in a browser', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);

      await expect(service.canShareTo('instagram-post')).resolves.toBe(false);
      expect(mockSocialShare.canShareTo).not.toHaveBeenCalled();
    });
  });

  describe('shareTo', () => {
    const image = new Blob(['jpeg'], { type: 'image/jpeg' });

    afterEach(() => {
      for (const method of Object.values(mockSocialShare)) {
        method.mockReset();
      }
    });

    it.each([
      ['instagram-story', 'shareToInstagramStory'],
      ['instagram-post', 'shareToInstagramFeed'],
      ['facebook-story', 'shareToFacebookStory'],
    ] as const)(
      'writes the image to the cache and hands that file to %s',
      async (target, method) => {
        mockSocialShare[method].mockResolvedValue(undefined);

        await service.shareTo(target, image, FILE);

        expect(Filesystem.writeFile).toHaveBeenCalledWith(
          expect.objectContaining({ path: 'share-image/bitetribe-bite-1.jpg' }),
        );
        expect(mockSocialShare[method]).toHaveBeenCalledWith({
          path: 'file:///cache/image.jpg',
        });
      },
    );

    it('says so when the app is not there to take it', async () => {
      mockSocialShare.shareToInstagramStory.mockRejectedValue(
        Object.assign(new Error('gone'), { code: 'unavailable' }),
      );

      await expect(
        service.shareTo('instagram-story', image, FILE),
      ).rejects.toBeInstanceOf(ShareTargetUnavailableError);
    });

    it('says so when the user refused to let the app add the photo', async () => {
      mockSocialShare.shareToInstagramFeed.mockRejectedValue(
        Object.assign(new Error('denied'), { code: 'permission-denied' }),
      );

      await expect(
        service.shareTo('instagram-post', image, FILE),
      ).rejects.toBeInstanceOf(SaveImageDeniedError);
    });

    it('passes any other failure on', async () => {
      mockSocialShare.shareToFacebookStory.mockRejectedValue(
        new Error('disk full'),
      );

      await expect(
        service.shareTo('facebook-story', image, FILE),
      ).rejects.toThrow('disk full');
    });

    it('passes on a rejection that carries nothing', async () => {
      mockSocialShare.shareToInstagramStory.mockRejectedValue(undefined);

      await expect(
        service.shareTo('instagram-story', image, FILE),
      ).rejects.toBeUndefined();
    });
  });

  describe('canShareFiles', () => {
    afterEach(() => vi.restoreAllMocks());

    it('is always true on a device', () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);

      expect(service.canShareFiles()).toBe(true);
    });

    it('follows the Web Share API in a browser', () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);

      Object.assign(navigator, { canShare: () => true });
      expect(service.canShareFiles()).toBe(true);

      Object.assign(navigator, { canShare: () => false });
      expect(service.canShareFiles()).toBe(false);
    });

    it('is false in a browser without the Web Share API', () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      Object.assign(navigator, { canShare: undefined });

      expect(service.canShareFiles()).toBe(false);
    });
  });
});
