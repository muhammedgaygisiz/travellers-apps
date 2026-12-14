export const FirebaseStorage = {
  uploadFile: vi.fn((_: any, callback: any): void => {
    callback({ completed: true }, null);
  }),
  deleteFile: vi.fn(),
  getDownloadUrl: vi.fn().mockResolvedValue({
    downloadUrl: 'https://url-to-mirrored-image.com/avatar.jpg',
  }),
};
