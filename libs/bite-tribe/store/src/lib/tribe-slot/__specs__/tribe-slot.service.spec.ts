import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService, ProfileApiService } from 'bite-tribe/api';
import type { Bite, Geopoint, PublicUser, TimelineBite } from 'model';
import { BehaviorSubject } from 'rxjs';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { BiteTribeStoreService } from '../../bite-tribe-store.service';
import { TribeSlotService } from '../tribe-slot.service';

const HERE: Geopoint = { latitude: 47.37, longitude: 8.54 };
const HOUR_MS = 60 * 60 * 1000;
const hoursAgo = (hours: number): string =>
  new Date(Date.now() - hours * HOUR_MS).toISOString();

/** Posted an hour ago, 1 km away: in the rail until opened. */
const near: Bite = {
  id: 'near',
  name: 'Ramen',
  userId: 'ana',
  createdAt: hoursAgo(1),
  position: { latitude: 47.38, longitude: 8.54 },
} as Bite;
/** Posted 30 hours ago in Vienna: never in the rail. */
const far: Bite = {
  id: 'far',
  name: 'Pho',
  userId: 'tom',
  city: 'Vienna',
  createdAt: hoursAgo(30),
  position: { latitude: 48.21, longitude: 16.37 },
} as Bite;

const timeline = (...bites: Bite[]): TimelineBite[] =>
  bites.map((bite) => ({ bite }));

describe(TribeSlotService.name, () => {
  let userId$: BehaviorSubject<string | undefined>;
  let profile$: BehaviorSubject<Partial<PublicUser> | undefined>;
  let position$: BehaviorSubject<Geopoint | undefined>;
  let blocked$: BehaviorSubject<string[]>;
  let api: { timeline: jest.Mock; markTimelineBiteViewed: jest.Mock };
  let profileApi: { getUserById: jest.Mock };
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
    api = {
      timeline: jest.fn().mockResolvedValue(timeline(far, near)),
      markTimelineBiteViewed: jest.fn().mockResolvedValue(undefined),
    };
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

    expect(api.timeline).not.toHaveBeenCalled();
  });

  it('rails the unopened recent Bite with its named author', async () => {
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

    expect(api.timeline).not.toHaveBeenCalled();
    expect(service.slot()).toBeUndefined();

    profile$.next({ userId: 'me' });
    await settle();
    profile$.next({ userId: 'me', displayName: 'Me' });
    await settle();

    expect(api.timeline).toHaveBeenCalledTimes(1);
  });

  it('leaves a Bite the member had opened out of the rail', async () => {
    api.timeline.mockResolvedValue([
      { bite: far },
      { bite: near, viewedAt: hoursAgo(0.5) },
    ]);
    await settle();

    expect(service.slot()).toMatchObject({ state: 'nearby', count: 1 });
  });

  it('drops a Bite from the rail as soon as it is opened, and writes viewedAt', async () => {
    await settle();

    service.markViewed('near');
    service.markViewed('near');
    await settle();

    expect(service.slot()).toMatchObject({ state: 'nearby', count: 1 });
    expect(api.markTimelineBiteViewed).toHaveBeenCalledTimes(1);
    const [biteId, viewedAt] = api.markTimelineBiteViewed.mock.calls[0];
    expect(biteId).toBe('near');
    expect(Date.parse(viewedAt)).not.toBeNaN();
  });

  it('writes nothing for a Bite outside the timeline or already opened', async () => {
    api.timeline.mockResolvedValue([{ bite: near, viewedAt: hoursAgo(0.5) }]);
    await settle();

    service.markViewed('near');
    service.markViewed('stranger-bite');

    expect(api.markTimelineBiteViewed).not.toHaveBeenCalled();
  });

  it('marks a Bite opened before the timeline was read once it is', async () => {
    profile$.next(undefined);
    await settle();

    service.markViewed('near');
    profile$.next({ userId: 'me' });
    await settle();

    expect(api.markTimelineBiteViewed).toHaveBeenCalledWith(
      'near',
      expect.any(String),
    );
    expect(service.slot()?.state).toBe('nearby');
  });

  it('keeps the Bite out of the rail when the viewedAt write fails', async () => {
    api.markTimelineBiteViewed.mockRejectedValue(new Error('offline'));
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    await settle();

    service.markViewed('near');
    await settle();

    expect(service.slot()?.state).toBe('nearby');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('lets a Bite age out of the rail when the app is visible again', async () => {
    await settle();
    expect(service.slot()?.state).toBe('rail');

    const later = Date.now() + 24 * HOUR_MS;
    const now = jest.spyOn(Date, 'now').mockReturnValue(later);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();

    expect(service.slot()?.state).toBe('nearby');
    now.mockRestore();
  });

  it('keeps one clock, stops it while hidden, and drops it when destroyed', async () => {
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    const clearIntervalSpy = jest.spyOn(globalThis, 'clearInterval');
    const removeListener = jest.spyOn(document, 'removeEventListener');
    await settle();

    service.request();
    expect(setIntervalSpy).not.toHaveBeenCalled();

    const later = Date.now() + 24 * HOUR_MS;
    const now = jest.spyOn(Date, 'now').mockReturnValue(later);
    const hidden = jest
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();

    expect(service.slot()?.state).toBe('rail');

    TestBed.resetTestingModule();

    expect(clearIntervalSpy).toHaveBeenCalled();
    expect(removeListener).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    [setIntervalSpy, clearIntervalSpy, removeListener, now, hidden].forEach(
      (spy) => spy.mockRestore(),
    );
  });

  it('reads the timeline again once the member follows or unfollows someone', async () => {
    profile$.next({ userId: 'me', followingCount: 2 });
    await settle();
    expect(api.timeline).toHaveBeenCalledTimes(1);

    api.timeline.mockResolvedValue(timeline(far));
    profile$.next({ userId: 'me', followingCount: 1 });
    await settle();

    expect(api.timeline).toHaveBeenCalledTimes(2);
    expect(service.slot()).toMatchObject({ state: 'far', bite: { id: 'far' } });

    // Any other profile write reads nothing.
    profile$.next({ userId: 'me', followingCount: 1, displayName: 'Me' });
    await settle();

    expect(api.timeline).toHaveBeenCalledTimes(2);
  });

  it('names the most recent Bite without a position once nothing is recent', async () => {
    api.timeline.mockResolvedValue(timeline(far));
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
    api.timeline.mockRejectedValue(new Error('offline'));
    await settle();

    expect(service.slot()).toEqual({ state: 'empty' });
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
