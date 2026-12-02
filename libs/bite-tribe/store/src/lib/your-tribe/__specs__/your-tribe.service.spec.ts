import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import type { Bite, Geopoint, Like } from 'model';
import { BehaviorSubject } from 'rxjs';
import { BiteTribeStoreService } from '../../bite-tribe-store.service';
import { YourTribeService } from '../your-tribe.service';

const near: Bite = {
  id: 'near',
  name: 'Ramen',
  userId: 'ana',
  createdAt: '2026-11-01T12:00:00.000Z',
  position: { latitude: 47.38, longitude: 8.54 },
} as Bite;
const far: Bite = {
  id: 'far',
  name: 'Pho',
  userId: 'ben',
  createdAt: '2026-11-20T12:00:00.000Z',
  position: { latitude: 48.86, longitude: 2.35 },
} as Bite;

describe(YourTribeService.name, () => {
  let userId$: BehaviorSubject<string | undefined>;
  let blocked$: BehaviorSubject<string[]>;
  let likes$: BehaviorSubject<Like[]>;
  let api: { timelineBites: jest.Mock; loadLikesForBites: jest.Mock };
  let store: Record<string, unknown>;
  let service: YourTribeService;

  /** Lets the resource's read run and settle. */
  const settle = async (): Promise<void> => {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
  };

  beforeEach(() => {
    userId$ = new BehaviorSubject<string | undefined>('me');
    blocked$ = new BehaviorSubject<string[]>([]);
    likes$ = new BehaviorSubject<Like[]>([]);
    api = {
      timelineBites: jest.fn().mockResolvedValue([far, near]),
      loadLikesForBites: jest.fn().mockResolvedValue([]),
    };
    store = {
      userId$,
      position$: new BehaviorSubject<Geopoint>({
        latitude: 47.37,
        longitude: 8.54,
      }),
      likes$,
      exchangeRates$: new BehaviorSubject({}),
      blockedUserIds$: blocked$,
      notifyLikesLoaded: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: BiteTribeStoreService, useValue: store },
        { provide: BiteTribeApiService, useValue: api },
      ],
    });
    service = TestBed.inject(YourTribeService);
  });

  it('lists the timeline nearest first by default', async () => {
    await settle();

    expect(service.sorting()).toBe('distance');
    expect(service.bites().map(({ id }) => id)).toEqual(['near', 'far']);
    expect(service.bites()[0].distance).toBe('1.11');
  });

  it('reorders the list when the sort changes', async () => {
    await settle();

    service.setSorting('createdAt');

    expect(service.bites().map(({ id }) => id)).toEqual(['far', 'near']);
  });

  it('leaves out somebody blocked since the list was read', async () => {
    await settle();

    blocked$.next(['ben']);

    expect(service.bites().map(({ id }) => id)).toEqual(['near']);
  });

  it('carries the member likes of each Bite', async () => {
    await settle();

    likes$.next([{ biteId: 'near', userId: 'me' } as Like]);

    expect(service.bites().find(({ id }) => id === 'near')?.likes).toEqual([
      { biteId: 'near', userId: 'me' },
    ]);
    expect(api.loadLikesForBites).toHaveBeenCalledWith([far, near], 'me');
  });

  it('still lists the Bites when their likes cannot be read', async () => {
    api.loadLikesForBites.mockRejectedValue(new Error('offline'));
    await settle();

    expect(service.bites().map(({ id }) => id)).toEqual(['near', 'far']);
    expect(store['notifyLikesLoaded']).not.toHaveBeenCalled();
  });

  it('is empty once a readable timeline holds nothing', async () => {
    api.timelineBites.mockResolvedValue([]);
    await settle();

    expect(service.isEmpty()).toBe(true);
    expect(service.failed()).toBe(false);
  });

  it('reports a failed read instead of an empty tribe', async () => {
    api.timelineBites.mockRejectedValue(new Error('permission-denied'));
    await settle();

    expect(service.failed()).toBe(true);
    expect(service.isEmpty()).toBe(false);
    expect(service.bites()).toEqual([]);
  });

  it('reads nothing until somebody is signed in', async () => {
    userId$.next(undefined);
    await settle();

    expect(api.timelineBites).not.toHaveBeenCalled();
    expect(service.isEmpty()).toBe(false);
  });

  it('reads again on reload, so an unfollow shows on return', async () => {
    await settle();
    api.timelineBites.mockResolvedValue([near]);

    service.reload();
    await settle();

    expect(api.timelineBites).toHaveBeenCalledTimes(2);
    expect(service.bites().map(({ id }) => id)).toEqual(['near']);
  });
});
