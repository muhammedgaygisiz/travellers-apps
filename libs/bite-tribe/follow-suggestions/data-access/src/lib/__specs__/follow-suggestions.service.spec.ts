import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProfileApiService, SettingsApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { FollowSuggestion, PublicUser, Settings } from 'model';
import { of, throwError } from 'rxjs';
import { AnalyticsService } from 'ta-firestore';
import { ToastService } from 'toast';
import { CelebrationService } from 'celebration';
import {
  FOLLOW_SUGGESTIONS_DISMISS_MS,
  FollowSuggestionsService,
} from '../follow-suggestions.service';

const getLocationPermissionState = vi.hoisted(() => vi.fn());
const getCurrentPosition = vi.hoisted(() => vi.fn());

vi.mock('geolocation', () => ({
  getLocationPermissionState: (): unknown => getLocationPermissionState(),
  getCurrentPosition: (): unknown => getCurrentPosition(),
}));

const ana: FollowSuggestion = {
  userId: 'ana',
  displayName: 'Ana',
  biteCount: 4,
  reason: 'nearby',
};
const ben: FollowSuggestion = {
  userId: 'ben',
  displayName: 'Ben',
  biteCount: 2,
  reason: 'active',
};

describe(FollowSuggestionsService.name, () => {
  let service: FollowSuggestionsService;
  let profileSignal: WritableSignal<Partial<PublicUser> | undefined>;
  let settings: WritableSignal<Partial<Settings> | undefined>;
  let position: WritableSignal<
    { latitude: number; longitude: number } | undefined
  >;
  let blockedUserIds: WritableSignal<string[]>;
  const profileApi = {
    fetchFollowSuggestions: vi.fn(),
    follow: vi.fn(),
    followsAnyone: vi.fn(),
  };
  const celebrate = vi.fn();
  const settingsApi = { mergeSettings: vi.fn() };
  const notifySavedSettings = vi.fn();
  const logEvent = vi.fn();
  const present = vi.fn();

  const settle = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  };

  const create = (): void => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ProfileApiService, useValue: profileApi },
        { provide: SettingsApiService, useValue: settingsApi },
        {
          provide: BiteTribeStoreService,
          useValue: {
            userId: signal('viewer'),
            publicUser: profileSignal,
            settings,
            position,
            blockedUserIds,
            notifySavedSettings,
          },
        },
        { provide: AnalyticsService, useValue: { logEvent } },
        { provide: ToastService, useValue: { present } },
        { provide: CelebrationService, useValue: { celebrate } },
      ],
    });
    service = TestBed.inject(FollowSuggestionsService);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    profileSignal = signal<Partial<PublicUser> | undefined>({
      followingCount: 0,
    });
    settings = signal<Partial<Settings> | undefined>({
      currency: 'CHF',
    });
    position = signal<{ latitude: number; longitude: number } | undefined>(
      undefined,
    );
    blockedUserIds = signal<string[]>([]);
    profileApi.fetchFollowSuggestions.mockResolvedValue([ana, ben]);
    profileApi.follow.mockResolvedValue(undefined);
    profileApi.followsAnyone.mockResolvedValue(true);
    celebrate.mockResolvedValue(undefined);
    getLocationPermissionState.mockResolvedValue('unsupported');
    create();
  });

  it('asks nothing until a surface requests suggestions', async () => {
    await settle();

    expect(profileApi.fetchFollowSuggestions).not.toHaveBeenCalled();
    expect(service.suggestions()).toEqual([]);
  });

  it('loads them once requested', async () => {
    service.request();
    await settle();

    expect(service.suggestions()).toEqual([ana, ben]);
  });

  // GitHub issue #1609.
  it('drops somebody blocked while the suggestions are on screen', async () => {
    service.request();
    await settle();

    blockedUserIds.set(['ana']);

    expect(service.suggestions()).toEqual([ben]);
  });

  it('sends the position the feed already read', async () => {
    position.set({ latitude: 46.9, longitude: 7.4 });
    service.request();
    await settle();

    expect(profileApi.fetchFollowSuggestions).toHaveBeenCalledWith({
      latitude: 46.9,
      longitude: 7.4,
    });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('reads a fresh position where location is already granted', async () => {
    getLocationPermissionState.mockResolvedValue('granted');
    getCurrentPosition.mockReturnValue(
      of({ coords: { latitude: 47.37, longitude: 8.54 } }),
    );
    service.request();
    await settle();

    expect(profileApi.fetchFollowSuggestions).toHaveBeenCalledWith({
      latitude: 47.37,
      longitude: 8.54,
    });
  });

  it('asks without a position when a granted read fails', async () => {
    getLocationPermissionState.mockResolvedValue('granted');
    getCurrentPosition.mockReturnValue(throwError(() => new Error('timeout')));
    service.request();
    await settle();

    expect(profileApi.fetchFollowSuggestions).toHaveBeenCalledWith(undefined);
    expect(service.suggestions()).toEqual([ana, ben]);
  });

  it('never reads a position without an existing grant', async () => {
    getLocationPermissionState.mockResolvedValue('prompt');
    service.request();
    await settle();

    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(profileApi.fetchFollowSuggestions).toHaveBeenCalledWith(undefined);
  });

  it('shows nothing when the call fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    profileApi.fetchFollowSuggestions.mockRejectedValue(new Error('down'));
    service.request();
    await settle();

    expect(service.suggestions()).toEqual([]);
  });

  describe('follow', () => {
    beforeEach(async () => {
      service.request();
      await settle();
    });

    it('drops the person from the list and counts the follow', async () => {
      await expect(service.follow(ben, 'onboarding')).resolves.toBe(true);

      expect(profileApi.follow).toHaveBeenCalledWith('ben');
      expect(service.suggestions()).toEqual([ana]);
      expect(service.followsAnyone()).toBe(true);
      expect(logEvent).toHaveBeenCalledWith('follow_suggestion_followed', {
        surface: 'onboarding',
        position: 2,
        reason: 'active',
      });
      expect(logEvent).toHaveBeenCalledWith('user_followed', {
        entry_point: 'suggestion',
      });
    });

    it('keeps the person and says so when the write fails', async () => {
      profileApi.follow.mockRejectedValue(new Error('permission-denied'));

      await expect(service.follow(ana, 'home')).resolves.toBe(false);

      expect(service.suggestions()).toEqual([ana, ben]);
      expect(service.pendingIds().size).toBe(0);
      expect(service.followsAnyone()).toBe(false);
      expect(present).toHaveBeenCalledWith({
        messageKey: 'follow-suggestions-follow-failed',
        outcome: 'failure',
      });
      expect(logEvent).not.toHaveBeenCalled();
    });

    it('marks the person pending while the write runs', async () => {
      let finish: () => void = () => undefined;
      profileApi.follow.mockReturnValue(
        new Promise<void>((resolve) => (finish = resolve)),
      );

      const following = service.follow(ana, 'home');

      expect(service.pendingIds().has('ana')).toBe(true);
      await expect(service.follow(ana, 'home')).resolves.toBe(false);
      finish();
      await following;
      expect(service.pendingIds().has('ana')).toBe(false);
      expect(profileApi.follow).toHaveBeenCalledTimes(1);
    });

    it('celebrates the first follow by display name', async () => {
      profileApi.followsAnyone.mockResolvedValue(false);

      await service.follow(ben, 'onboarding');

      expect(celebrate).toHaveBeenCalledTimes(1);
      expect(celebrate).toHaveBeenCalledWith('first-follow', { user: 'Ben' });
    });

    it('asks before the write, which would count as a follow', async () => {
      const order: string[] = [];
      profileApi.followsAnyone.mockImplementation(async () => {
        order.push('followsAnyone');
        return false;
      });
      profileApi.follow.mockImplementation(async () => {
        order.push('follow');
      });

      await service.follow(ben, 'home');

      expect(order).toEqual(['followsAnyone', 'follow']);
    });

    it('celebrates nothing for a later follow', async () => {
      await service.follow(ben, 'following');

      expect(celebrate).not.toHaveBeenCalled();
    });

    it('celebrates nothing when it cannot tell', async () => {
      profileApi.followsAnyone.mockResolvedValue(undefined);

      await service.follow(ben, 'home');

      expect(celebrate).not.toHaveBeenCalled();
    });

    it('celebrates nothing when the follow fails', async () => {
      profileApi.followsAnyone.mockResolvedValue(false);
      profileApi.follow.mockRejectedValue(new Error('permission-denied'));

      await service.follow(ben, 'home');

      expect(celebrate).not.toHaveBeenCalled();
    });
  });

  it('counts a shown list with its surface and size', () => {
    service.trackShown('following', 3);

    expect(logEvent).toHaveBeenCalledWith('follow_suggestions_shown', {
      surface: 'following',
      count: 3,
    });
  });

  describe('the home card', () => {
    it('is shown to somebody who follows nobody', async () => {
      service.request();
      await settle();

      expect(service.homeCardVisible()).toBe(true);
    });

    it('is wanted by a profile written before follow counts existed', () => {
      profileSignal.set({});

      expect(service.followsAnyone()).toBe(false);
      expect(service.homeCardWanted()).toBe(true);
    });

    it('is wanted while settings have not loaded', () => {
      settings.set(undefined);

      expect(service.homeCardWanted()).toBe(true);
    });

    it('is not wanted before the profile has arrived', () => {
      profileSignal.set(undefined);

      expect(service.followsAnyone()).toBe(false);
      expect(service.homeCardWanted()).toBe(false);
    });

    it('is not wanted by somebody who already follows people', () => {
      profileSignal.set({ followingCount: 2 });

      expect(service.homeCardWanted()).toBe(false);
    });

    it('is still allowed to somebody who follows people, for the tribe slot (#2388)', () => {
      profileSignal.set({ followingCount: 2 });

      expect(service.homeCardAllowed()).toBe(true);
    });

    it('goes after the first follow', async () => {
      service.request();
      await settle();

      await service.follow(ana, 'home');

      expect(service.homeCardVisible()).toBe(false);
    });

    it('stays away for a week once dismissed, and saves only that field', async () => {
      settingsApi.mergeSettings.mockResolvedValue(undefined);

      await service.dismissHomeCard();

      expect(service.homeCardWanted()).toBe(false);
      expect(service.homeCardAllowed()).toBe(false);
      expect(settingsApi.mergeSettings).toHaveBeenCalledWith({
        followSuggestionsDismissedAt: expect.any(String),
      });
      expect(notifySavedSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          currency: 'CHF',
          followSuggestionsDismissedAt: expect.any(String),
        }),
      );
    });

    it('saves the dismissal before settings have loaded without touching the store', async () => {
      settings.set(undefined);
      settingsApi.mergeSettings.mockResolvedValue(undefined);

      await service.dismissHomeCard();

      expect(settingsApi.mergeSettings).toHaveBeenCalled();
      expect(notifySavedSettings).not.toHaveBeenCalled();
      expect(service.homeCardWanted()).toBe(false);
    });

    it('stays dismissed for the session when the save fails', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      settingsApi.mergeSettings.mockRejectedValue(new Error('offline'));

      await service.dismissHomeCard();

      expect(service.homeCardWanted()).toBe(false);
    });

    it('comes back once the week is over', () => {
      settings.set({
        followSuggestionsDismissedAt: new Date(
          Date.now() - FOLLOW_SUGGESTIONS_DISMISS_MS - 1000,
        ).toISOString(),
      });

      expect(service.homeCardWanted()).toBe(true);
    });

    it('honours a dismissal saved on another device', () => {
      settings.set({
        followSuggestionsDismissedAt: new Date(Date.now() - 1000).toISOString(),
      });

      expect(service.homeCardWanted()).toBe(false);
    });
  });
});
