import { loadBiteById } from '../load-bite-by-id';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import type { MockInstance } from 'vitest';

describe('loadBiteById', () => {
  let getDocumentSpy: MockInstance;

  beforeEach(() => {
    getDocumentSpy = vi.spyOn(FirebaseFirestore, 'getDocument').mockReturnValue(
      Promise.resolve({
        snapshot: {
          data: {},
          id: '123',
        } as any,
      }),
    );
  });

  it('should load bite', async () => {
    const bite = await loadBiteById('123');

    expect(getDocumentSpy).toHaveBeenCalledWith({
      reference: `bites/123`,
    });

    expect(bite).toEqual({
      id: '123',
      likes: [],
    });
  });
});
