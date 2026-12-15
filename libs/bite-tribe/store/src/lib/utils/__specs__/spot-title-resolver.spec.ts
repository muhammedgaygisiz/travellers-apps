import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  convertToParamMap,
  RouterStateSnapshot,
} from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import type { Bucketlist } from 'model';
import { bucketlists } from '../../bucketlists/selectors';
import { spotTitleResolver } from '../spot-title-resolver';

const list = {
  id: 'list-1',
  name: 'Asia',
  userId: 'me',
  biteIds: [],
  spots: [
    {
      placeId: 'g-1',
      name: 'Nasi Kandar Pelita',
      address: '',
      position: { latitude: 3.1593, longitude: 101.7136 },
      addedAt: 0,
    },
  ],
} as Bucketlist;

const titleOf = (lists: Bucketlist[], placeId: string): unknown => {
  TestBed.configureTestingModule({
    providers: [
      provideMockStore({
        selectors: [{ selector: bucketlists, value: lists }],
      }),
    ],
  });
  const route = {
    paramMap: convertToParamMap({ bucketlistId: 'list-1', placeId }),
  } as ActivatedRouteSnapshot;

  return TestBed.runInInjectionContext(() =>
    spotTitleResolver(route, {} as RouterStateSnapshot),
  );
};

describe('spotTitleResolver', () => {
  it("names the spot's page after the spot", () => {
    expect(titleOf([list], 'g-1')).toBe('Nasi Kandar Pelita');
  });

  it('says Spot while the lists are not read', () => {
    expect(titleOf([], 'g-1')).toBe('Spot');
  });

  it('says Spot once the spot is gone from its list', () => {
    expect(titleOf([list], 'other')).toBe('Spot');
  });
});
