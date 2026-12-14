import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { hasBitesByUser } from '../has-bites-by-user';
import type { MockInstance } from 'vitest';

describe('hasBitesByUser', () => {
  const getCollection = (snapshots: unknown[]): MockInstance =>
    vi
      .spyOn(FirebaseFirestore, 'getCollection')
      .mockResolvedValue({ snapshots } as Awaited<
        ReturnType<typeof FirebaseFirestore.getCollection>
      >);

  it("reads at most one of the user's Bites", async () => {
    const spy = getCollection([]);

    await hasBitesByUser('leela');

    expect(spy).toHaveBeenCalledWith({
      reference: 'bites',
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          { type: 'where', fieldPath: 'userId', opStr: '==', value: 'leela' },
        ],
      },
      queryConstraints: [{ type: 'limit', limit: 1 }],
    });
  });

  it('is true when the user has a Bite', async () => {
    getCollection([{ id: 'bite-1', data: {} }]);

    await expect(hasBitesByUser('leela')).resolves.toBe(true);
  });

  it('is false when the user has none', async () => {
    getCollection([]);

    await expect(hasBitesByUser('leela')).resolves.toBe(false);
  });
});
