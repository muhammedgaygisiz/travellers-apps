import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { BiteTribeApiService, loadVisibleProfile } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { Bite, PublicUser, YearRecapTotals } from 'model';
import { AnalyticsService } from 'ta-firestore';
import { YearRecapDataAccessService } from '../year-recap-data-access.service';

vi.mock('@capacitor-firebase/firestore', () => ({
  FirebaseFirestore: { getDocument: vi.fn() },
}));
vi.mock('bite-tribe/store', () => ({ BiteTribeStoreService: class {} }));
vi.mock('ta-firestore', () => ({
  AnalyticsService: class {},
  AnalyticsEvent: {
    YearRecapOpened: 'year_recap_opened',
    YearRecapFinished: 'year_recap_finished',
    YearRecapShared: 'year_recap_shared',
  },
}));
vi.mock('bite-tribe/api', () => ({
  BiteTribeApiService: class {},
  loadVisibleProfile: vi.fn(),
  // The details page's rule, which has a spec of its own in the API library.
  visibleTaggedUsers: (users: PublicUser[], blocked: string[]): PublicUser[] =>
    users.filter((user) => user.public && !blocked.includes(user.userId)),
}));

const OPENS = Date.parse('2026-12-28T00:00:00+01:00');
const CLOSES = Date.parse('2027-02-01T00:00:00+01:00');
const TOTALS: YearRecapTotals = {
  year: 2026,
  opensAtTimestamp: OPENS,
  closesAtTimestamp: CLOSES,
  biteCount: 1940,
  countryCount: 41,
  cityCount: 212,
  updatedAtTimestamp: OPENS,
};

const bite = (id: string, fields: Partial<Bite> = {}): Bite => ({
  id,
  name: id,
  image: '',
  place: '',
  price: 1,
  position: { latitude: 0, longitude: 0 },
  createdAtTimestamp: Date.UTC(2026, 5, 1),
  imageStatus: 'uploaded',
  ...fields,
});

const profile = (userId: string, isPublic = true): PublicUser => ({
  userId,
  public: isPublic,
  displayName: isPublic ? userId : '',
  email: '',
  photoUrl: '',
});

describe(YearRecapDataAccessService.name, () => {
  const userId = signal<string | undefined>('me');
  const publicUser = signal<{ biteCount?: number } | undefined>({
    biteCount: 1,
  });
  const blockedUserIds = signal<string[]>([]);
  const bitesByUser = vi.fn<(uid: string) => Promise<Bite[]>>();
  const logEvent = vi.fn();
  let service: YearRecapDataAccessService;

  const storeTotals = (data: unknown): void => {
    vi.mocked(FirebaseFirestore.getDocument).mockResolvedValue({
      snapshot: { data },
    } as never);
  };

  const settle = async (): Promise<void> => {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: OPENS });
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    userId.set('me');
    publicUser.set({ biteCount: 1 });
    blockedUserIds.set([]);
    bitesByUser.mockResolvedValue([bite('kunefe')]);
    vi.mocked(loadVisibleProfile).mockImplementation(async (uid) =>
      profile(uid),
    );
    storeTotals(TOTALS);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BiteTribeStoreService,
          useValue: { userId, publicUser, blockedUserIds },
        },
        { provide: BiteTribeApiService, useValue: { bitesByUser } },
        { provide: AnalyticsService, useValue: { logEvent } },
      ],
    });
    service = TestBed.inject(YearRecapDataAccessService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  describe('the home card', () => {
    it('shows the year and its photos while the recap is open', async () => {
      await service.refreshCard();
      await settle();

      expect(FirebaseFirestore.getDocument).toHaveBeenCalledWith({
        reference: 'meta/yearRecap',
      });
      expect(service.card()).toMatchObject({ year: 2026, hasBites: true });
      expect(service.card()?.photoBites).toHaveLength(1);
    });

    it('opens and closes at the stored moments while the app stays open', async () => {
      vi.setSystemTime(OPENS - 60_000);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          {
            provide: BiteTribeStoreService,
            useValue: { userId, publicUser, blockedUserIds },
          },
          { provide: BiteTribeApiService, useValue: { bitesByUser } },
          { provide: AnalyticsService, useValue: { logEvent } },
        ],
      });
      service = TestBed.inject(YearRecapDataAccessService);

      await service.refreshCard();
      await settle();
      expect(service.card()).toBeUndefined();
      expect(bitesByUser).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(60_000);
      await settle();
      expect(service.card()).toBeDefined();

      vi.setSystemTime(CLOSES);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(service.card()).toBeUndefined();
    });

    it.each([null, {}, { ...TOTALS, year: '2026' }])(
      'shows nothing for the document %j',
      async (data) => {
        storeTotals(data);
        await service.refreshCard();
        await settle();

        expect(service.card()).toBeUndefined();
        expect(bitesByUser).not.toHaveBeenCalled();
      },
    );

    it('reads the Bites again only when their number changed', async () => {
      await service.refreshCard();
      await settle();
      // As Firestore does it: another object with the same content.
      storeTotals({ ...TOTALS });
      await service.refreshCard();
      await settle();
      expect(bitesByUser).toHaveBeenCalledTimes(1);

      publicUser.set({ biteCount: 2 });
      await settle();
      expect(bitesByUser).toHaveBeenCalledTimes(2);
    });

    it('never shows the card of the account before', async () => {
      await service.refreshCard();
      await settle();
      bitesByUser.mockReturnValue(new Promise(() => undefined));

      userId.set('somebody-else');
      await settle();

      expect(service.card()).toBeUndefined();
    });

    it('has its answer once the card is decided (issue #2545)', async () => {
      expect(service.cardSettled()).toBe(false);

      await service.refreshCard();
      expect(service.cardSettled()).toBe(false);

      await settle();
      expect(service.cardSettled()).toBe(true);
      expect(service.card()).toBeDefined();
    });

    it('has its answer when no recap is open', async () => {
      storeTotals(undefined);
      await service.refreshCard();

      expect(service.cardSettled()).toBe(true);
    });

    it('has its answer when a read fails', async () => {
      bitesByUser.mockRejectedValue(new Error('offline'));
      await service.refreshCard();
      await settle();

      expect(service.cardSettled()).toBe(true);
      expect(service.card()).toBeUndefined();
    });

    it('asks for the Bites again after they could not be read', async () => {
      bitesByUser.mockRejectedValueOnce(new Error('offline'));
      await service.refreshCard();
      await settle();
      expect(service.card()).toBeUndefined();

      storeTotals({ ...TOTALS });
      await service.refreshCard();
      await settle();
      expect(service.card()).toBeDefined();
    });

    it('keeps what it knew when the dates cannot be read', async () => {
      await service.refreshCard();
      await settle();
      vi.mocked(FirebaseFirestore.getDocument).mockRejectedValue(
        new Error('offline'),
      );

      await service.refreshCard();

      expect(service.card()).toBeDefined();
    });

    it('asks again when the app comes back, not when it goes away', async () => {
      await service.refreshCard();
      const visibility = vi.spyOn(document, 'visibilityState', 'get');
      vi.mocked(FirebaseFirestore.getDocument).mockClear();

      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(FirebaseFirestore.getDocument).not.toHaveBeenCalled();

      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(FirebaseFirestore.getDocument).toHaveBeenCalledTimes(1);
      visibility.mockRestore();
    });

    it('waits for the profile, which may not have a Bite count', async () => {
      publicUser.set(undefined);
      await service.refreshCard();
      await settle();
      expect(bitesByUser).not.toHaveBeenCalled();

      publicUser.set({});
      await settle();
      expect(service.card()).toBeDefined();
    });

    it('drops Bites that arrive after the account has changed', async () => {
      let arrive: (bites: Bite[]) => void = () => undefined;
      bitesByUser.mockReturnValueOnce(
        new Promise((resolve) => (arrive = resolve)),
      );
      bitesByUser.mockResolvedValueOnce([]);
      await service.refreshCard();
      await settle();

      userId.set('somebody-else');
      await settle();
      arrive([bite('kunefe')]);
      await settle();

      expect(service.card()).toMatchObject({ hasBites: false });
    });

    it('shows nothing while the document does not exist', async () => {
      vi.mocked(FirebaseFirestore.getDocument).mockResolvedValue({} as never);

      await service.refreshCard();
      await settle();

      expect(service.card()).toBeUndefined();
    });

    // `updateYearRecap` writes the totals without an opening until an operator
    // opens the recap (issue #2551).
    it('shows nothing while no operator has opened the recap', async () => {
      const { opensAtTimestamp: _notYet, ...unopened } = TOTALS;

      storeTotals(unopened);
      await service.refreshCard();
      await settle();

      expect(service.card()).toBeUndefined();
    });

    it('reads nothing for nobody', async () => {
      userId.set(undefined);

      await service.refreshCard();

      expect(FirebaseFirestore.getDocument).not.toHaveBeenCalled();
    });
  });

  describe('the recap', () => {
    it('counts a Bite posted since it was last opened', async () => {
      const first = await service.loadRecap();
      bitesByUser.mockResolvedValue([bite('kunefe'), bite('zopf')]);
      const second = await service.loadRecap();

      expect(first?.slides[0]).toMatchObject({ kind: 'year', biteCount: 1 });
      expect(second?.slides[0]).toMatchObject({ kind: 'year', biteCount: 2 });
    });

    it('is nothing while none is open', async () => {
      vi.setSystemTime(CLOSES);

      expect(await service.loadRecap()).toBeUndefined();
      expect(bitesByUser).not.toHaveBeenCalled();
    });

    it('rejects when the Bites cannot be read', async () => {
      bitesByUser.mockRejectedValue(new Error('offline'));

      await expect(service.loadRecap()).rejects.toThrow('offline');
    });

    it('leaves private, deleted, blocked and unreadable people out', async () => {
      const often = ['private', 'gone', 'blocked', 'broken'];
      bitesByUser.mockResolvedValue([
        bite('a', { taggedUserIds: [...often, 'ana'] }),
        bite('b', { taggedUserIds: [...often, 'ana'] }),
        bite('c', { taggedUserIds: [...often, 'ben'] }),
      ]);
      blockedUserIds.set(['blocked']);
      vi.mocked(loadVisibleProfile).mockImplementation(async (uid) => {
        if (uid === 'broken') {
          throw new Error('offline');
        }

        return uid === 'gone' ? undefined : profile(uid, uid !== 'private');
      });

      const recap = await service.loadRecap();

      expect(recap?.slides.find(({ kind }) => kind === 'table')).toEqual({
        kind: 'table',
        people: [
          { userId: 'ana', biteCount: 2 },
          { userId: 'ben', biteCount: 1 },
        ],
      });
      expect(recap?.people.map((person) => person.userId)).toEqual([
        'ana',
        'ben',
      ]);
    });
  });

  it('counts an opening with its slides, a finish and a share', () => {
    service.trackOpened(7);
    service.trackFinished();
    service.trackShared('best_dish', 'instagram_story');

    expect(logEvent.mock.calls).toEqual([
      ['year_recap_opened', { slide_count: 7 }],
      ['year_recap_finished'],
      ['year_recap_shared', { slide: 'best_dish', target: 'instagram_story' }],
    ]);
  });
});
