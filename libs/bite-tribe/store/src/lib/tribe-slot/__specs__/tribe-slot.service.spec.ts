import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService, ProfileApiService } from 'bite-tribe/api';
import type { Bite, Geopoint, PublicUser } from 'model';
import { BehaviorSubject } from 'rxjs';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { BiteTribeStoreService } from '../../bite-tribe-store.service';
import { TribeSlotService } from '../tribe-slot.service';

const HERE: Geopoint = { latitude: 47.37, longitude: 8.54 };

const near: Bite = {
  id: 'near',
  name: 'Ramen',
  userId: 'ana',
  createdAt: '2026-11-20T12:00:00.000Z',
  position: { latitude: 47.38, longitude: 8.54 },
} as Bite;
const far: Bite = {
  id: 'far',
  name: 'Pho',
  userId: 'tom',
  city: 'Vienna',
  createdAt: '2026-11-25T12:00:00.000Z',
  position: { latitude: 48.21, longitude: 16.37 },
} as Bite;

describe(TribeSlotService.name, () => {
  let userId$: BehaviorSubject<string | undefined>;
  let profile$: BehaviorSubject<Partial<PublicUser> | undefined>;
  let position$: BehaviorSubject<Geopoint | undefined>;
  let blocked$: BehaviorSubject<string[]>;
  let api: { timelineBites: jest.Mock };
  let profileApi: { getUserById: jest.Mock; markTribeSeen: jest.Mock };
  let analytics: { logEvent: jest.Mock };
  let service: TribeSlotService;

  const settle = async (): Promise<void> => {
    for (let i = 0; i < 3; i++) {
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();
    }
  };

  beforeEach(() => {
    userId$ = new BehaviorSubject<string | undefined>('me');
    profile$ = new BehaviorSubject<Partial<PublicUser> | undefined>({
      userId: 'me',
    });
    position$ = new BehaviorSubject<Geopoint | undefined>(HERE);
    blocked$ = new BehaviorSubject<string[]>([]);
    api = { timelineBites: jest.fn().mockResolvedValue([far, near]) };
    profileApi = {
      getUserById: jest.fn((userId: string) =>
        Promise.resolve(
          userId === 'ana'
            ? { userId, displayName: 'Ana', photoUrl: 'ana.jpg' }
            : userId === 'tom'
              ? { userId, displayName: 'Tom', photoUrl: '' }
              : undefined,
        ),
      ),
      markTribeSeen: jest.fn().mockResolvedValue(undefined),
    };
    analytics = { logEvent: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: BiteTribeStoreService,
          useValue: {
            userId$,
            publicUser$: profile$,
            position$,
            blockedUserIds$: blocked$,
          },
        },
        { provide: BiteTribeApiService, useValue: api },
        { provide: ProfileApiService, useValue: profileApi },
        { provide: AnalyticsService, useValue: analytics },
      ],
    });
    service = TestBed.inject(TribeSlotService);
    service.request();
  });

  it('reads nothing until home asks', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BiteTribeStoreService,
          useValue: {
            userId$,
            publicUser$: profile$,
            position$,
            blockedUserIds$: blocked$,
          },
        },
        { provide: BiteTribeApiService, useValue: api },
        { provide: ProfileApiService, useValue: profileApi },
        { provide: AnalyticsService, useValue: analytics },
      ],
    });
    TestBed.inject(TribeSlotService);
    await settle();

    expect(api.timelineBites).not.toHaveBeenCalled();
  });

  it('shows the rail with the named author when a nearby Bite is new', async () => {
    await settle();

    expect(service.slot()).toMatchObject({
      state: 'rail',
      newCount: 1,
      bites: [
        {
          bite: { id: 'near' },
          isNew: true,
          author: { userId: 'ana', displayName: 'Ana', photoUrl: 'ana.jpg' },
        },
      ],
    });
    expect(profileApi.getUserById).toHaveBeenCalledWith('ana');
  });

  it('waits for the profile before reading, and reads once per load', async () => {
    profile$.next(undefined);
    await settle();

    expect(api.timelineBites).not.toHaveBeenCalled();
    expect(service.slot()).toBeUndefined();

    profile$.next({ userId: 'me' });
    await settle();
    profile$.next({ userId: 'me', tribeSeenAt: '2026-12-01T00:00:00Z' });
    await settle();

    expect(api.timelineBites).toHaveBeenCalledTimes(1);
    // The marker written during this load does not clear its New marks.
    expect(service.slot()?.state).toBe('rail');
  });

  it('picks up the seen marker on the next load', async () => {
    await settle();
    profile$.next({ userId: 'me', tribeSeenAt: '2026-12-01T00:00:00Z' });

    service.reload();
    await settle();

    expect(service.slot()).toMatchObject({ state: 'nearby', count: 1 });
    expect(api.timelineBites).toHaveBeenCalledTimes(2);
  });

  it('reads the timeline again once the member follows or unfollows someone', async () => {
    profile$.next({ userId: 'me', followingCount: 2 });
    await settle();
    expect(api.timelineBites).toHaveBeenCalledTimes(1);

    api.timelineBites.mockResolvedValue([far]);
    profile$.next({ userId: 'me', followingCount: 1 });
    await settle();

    expect(api.timelineBites).toHaveBeenCalledTimes(2);
    expect(service.slot()).toMatchObject({ state: 'far', bite: { id: 'far' } });

    // Any other profile write, such as the seen marker, reads nothing.
    profile$.next({
      userId: 'me',
      followingCount: 1,
      tribeSeenAt: '2026-12-02T00:00:00Z',
    });
    await settle();

    expect(api.timelineBites).toHaveBeenCalledTimes(2);
  });

  it('names the most recent Bite without a position', async () => {
    position$.next(undefined);
    await settle();

    expect(service.slot()).toMatchObject({
      state: 'far',
      bite: { id: 'far' },
      author: { displayName: 'Tom', photoUrl: undefined },
    });
  });

  it('leaves out an author blocked since the read', async () => {
    blocked$.next(['ana', 'tom']);
    await settle();

    expect(service.slot()).toEqual({ state: 'empty' });
  });

  it('names an author it cannot read by uid alone', async () => {
    profileApi.getUserById.mockRejectedValue(new Error('denied'));
    await settle();

    expect(service.slot()).toMatchObject({
      state: 'rail',
      bites: [{ author: { userId: 'ana', displayName: undefined } }],
    });
  });

  it('falls back to the suggestions card when the timeline cannot be read', async () => {
    api.timelineBites.mockRejectedValue(new Error('offline'));
    await settle();

    expect(service.slot()).toEqual({ state: 'empty' });
  });

  it('marks the rail seen once per load, at the time of the read', async () => {
    await settle();

    await service.markRailSeen();
    await service.markRailSeen();

    expect(profileApi.markTribeSeen).toHaveBeenCalledTimes(1);
    const [seenAt] = profileApi.markTribeSeen.mock.calls[0];
    expect(Date.parse(seenAt)).not.toBeNaN();

    service.reload();
    await settle();
    await service.markRailSeen();

    expect(profileApi.markTribeSeen).toHaveBeenCalledTimes(2);
  });

  it('tries again after a failed marker write', async () => {
    profileApi.markTribeSeen.mockRejectedValueOnce(new Error('offline'));
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    await settle();

    await service.markRailSeen();
    await service.markRailSeen();

    expect(profileApi.markTribeSeen).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('writes no marker outside the rail', async () => {
    position$.next(undefined);
    await settle();

    await service.markRailSeen();

    expect(profileApi.markTribeSeen).not.toHaveBeenCalled();
  });

  it('tracks each shown state once per load, and See all', async () => {
    service.trackShown('rail');
    service.trackShown('rail');
    service.trackShown('far');
    service.reload();
    service.trackShown('rail');
    service.trackSeeAll('nearby');

    expect(analytics.logEvent.mock.calls).toEqual([
      [AnalyticsEvent.TribeSlotShown, { state: 'rail' }],
      [AnalyticsEvent.TribeSlotShown, { state: 'far' }],
      [AnalyticsEvent.TribeSlotShown, { state: 'rail' }],
      [AnalyticsEvent.TribeSlotSeeAll, { state: 'nearby' }],
    ]);
  });
});
