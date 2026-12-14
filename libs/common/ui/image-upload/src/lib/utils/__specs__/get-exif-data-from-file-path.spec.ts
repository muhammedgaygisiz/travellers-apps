import { getExifDataFromFilePath } from '../get-exif-data-from-file-path';
import * as EXIFR from 'exifr';
import { Filesystem } from '@capacitor/filesystem';
import type { Mock } from 'vitest';

vi.mock('exifr', () => ({
  parse: vi.fn(),
}));

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: {
    readFile: vi.fn(),
  },
}));

describe('getExifDataFromFilePath', () => {
  const mockFilePath = '/path/to/image.jpg';

  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should extract GPS position from valid EXIF data', async () => {
    const mockBase64 = 'base64data';
    (Filesystem.readFile as Mock).mockResolvedValue({
      data: mockBase64,
    });

    const mockBlob = new Blob(['test'], { type: 'image/jpeg' });
    (global.fetch as Mock).mockResolvedValue({
      blob: vi.fn().mockResolvedValue(mockBlob),
    });

    (EXIFR.parse as Mock).mockResolvedValue({
      latitude: 40.5,
      longitude: 74,
    });

    const result = await getExifDataFromFilePath(mockFilePath);
    expect(result).toEqual({
      latitude: 40.5,
      longitude: 74,
    });
    expect(Filesystem.readFile).toHaveBeenCalledWith({
      path: mockFilePath,
    });
    expect(EXIFR.parse).toHaveBeenCalled();
  });

  it('should return undefined if EXIF data is missing', async () => {
    const mockBase64 = 'base64data';
    (Filesystem.readFile as Mock).mockResolvedValue({
      data: mockBase64,
    });

    const mockBlob = new Blob(['test'], { type: 'image/jpeg' });
    (global.fetch as Mock).mockResolvedValue({
      blob: vi.fn().mockResolvedValue(mockBlob),
    });

    (EXIFR.parse as Mock).mockResolvedValue({});

    const result = await getExifDataFromFilePath(mockFilePath);
    expect(result).toBeUndefined();
  });

  it('should return undefined if an error is thrown', async () => {
    const error = new Error('File read error');
    (Filesystem.readFile as Mock).mockRejectedValue(error);

    const result = await getExifDataFromFilePath(mockFilePath);
    expect(result).toBeUndefined();
  });
});
