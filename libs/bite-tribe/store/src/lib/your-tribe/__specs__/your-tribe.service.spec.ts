import { ApplicationRef, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import type { Bite, Geopoint, Like } from 'model';
import { BiteTribeStoreService } from '../../bite-tribe-store.service';
import { YourTribeService } from '../your-tribe.service';
import type { Mock } from 'vitest';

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
  let userId: WritableSignal<string | undefined>;
  let blockedSignal: WritableSignal<string[]>;
  let likes: WritableSignal<Like[]>;
  let api: { timelineBites: Mock; loadLikesForBites: Mock };
  let store: Record<string, unknown>;
  let service: YourTribeService;

  /** Lets the resource's read run and settle. */
  const settle = async (): Promise<void> => {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
  };

  beforeEach(() => {
    userId = signal<string | undefined>('me');
    blockedSignal = signal<string[]>([]);
    likes = signal<Like[]>([]);
    api = {
      timelineBites: vi.fn().mockResolvedValue([far, near]),
      loadLikesForBites: vi.fn().mockResolvedValue([]),
    };
    store = {
      userId,
      position: signal<Geopoint>({
        latitude: 47.37,
        longitude: 8.54,
      }),
      likes,
      exchangeRates: signal({}),
      blockedUserIds: blockedSignal,
      notifyLikesLoaded: vi.fn(),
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

    blockedSignal.set(['ben']);

    expect(service.bites().map(({ id }) => id)).toEqual(['near']);
  });

  it('carries the member likes of each Bite', async () => {
    await settle();

    likes.set([{ biteId: 'near', userId: 'me' } as Like]);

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
    userId.set(undefined);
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
