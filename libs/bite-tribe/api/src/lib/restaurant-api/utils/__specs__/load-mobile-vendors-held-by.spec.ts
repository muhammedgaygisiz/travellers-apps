import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { loadMobileVendorsHeldBy } from '../load-mobile-vendors-held-by';
import type { Mock } from 'vitest';

vi.mock('@capacitor-firebase/firestore', () => ({
  FirebaseFirestore: { getCollection: vi.fn() },
}));

describe(loadMobileVendorsHeldBy.name, () => {
  it('should read the restaurants the account holds by one array-contains', async () => {
    (FirebaseFirestore.getCollection as Mock).mockResolvedValue({
      snapshots: [],
    });

    await loadMobileVendorsHeldBy('owner-1');

    expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
      reference: 'restaurants',
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          {
            type: 'where',
            fieldPath: 'ownerUserIds',
            opStr: 'array-contains',
            value: 'owner-1',
          },
        ],
      },
    });
  });

  it('should keep only the mobile ones, with their ids', async () => {
    (FirebaseFirestore.getCollection as Mock).mockResolvedValue({
      snapshots: [
        { id: 'truck', data: { name: 'Taco Truck', mobile: true } },
        { id: 'diner', data: { name: 'Corner Diner' } },
        { id: 'cart', data: { name: 'Bánh Mì Cart', mobile: false } },
      ],
    });

    const vendors = await loadMobileVendorsHeldBy('owner-1');

    expect(vendors).toEqual([
      { id: 'truck', name: 'Taco Truck', mobile: true },
    ]);
  });
});
