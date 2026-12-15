export const FirebaseFirestore = {
  updateDocument: vi.fn(),
  getDocument: vi.fn(),
  addDocument: vi.fn(),
  addCollectionSnapshotListener: vi.fn(),
  removeSnapshotListener: vi.fn(),
  setDocument: vi.fn(),
  getCountFromServer: vi.fn(),
  deleteDocument: vi.fn(),
  getCollection: vi.fn(),
  clearPersistence: vi.fn(),
  removeAllListeners: vi.fn(),
};

/** The plugin's write markers, as the plain objects it sends over the bridge. */
export const FieldValue = {
  arrayUnion: vi.fn((...elements: unknown[]) => ({
    __type__: 'arrayUnion',
    elements,
  })),
  arrayRemove: vi.fn((...elements: unknown[]) => ({
    __type__: 'arrayRemove',
    elements,
  })),
  delete: vi.fn(() => ({ __type__: 'delete' })),
};
