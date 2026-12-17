import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { ModalController, NavController } from '@ionic/angular';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ShareImageHandOffService } from 'bite-tribe/share-image-data-access';
import { YearRecapDataAccessService } from 'bite-tribe/year-recap-data-access';
import { YearRecapContainer } from '../year-recap.container';

vi.mock('@capacitor-firebase/analytics', () => ({
  FirebaseAnalytics: { setCurrentScreen: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('bite-tribe/year-recap-data-access', () => ({
  YearRecapDataAccessService: class {},
}));
vi.mock('bite-tribe/share-image-data-access', () => ({
  ShareImageHandOffService: class {},
}));

const RECAP = {
  totals: { year: 2026, biteCount: 5, countryCount: 2, cityCount: 3 },
  slides: [{ kind: 'tribe' }],
  people: [],
};

describe(YearRecapContainer.name, () => {
  let fixture: ComponentFixture<YearRecapContainer>;
  const dataAccess = {
    loadRecap: vi.fn(),
    trackOpened: vi.fn(),
    trackFinished: vi.fn(),
    trackShared: vi.fn(),
  };
  const navigateBack = vi.fn();
  const handOff = {
    installedApps: vi.fn(),
    canShareFiles: vi.fn(),
    openApp: vi.fn(),
    save: vi.fn(),
    share: vi.fn(),
  };
  const createModal = vi.fn();
  let dismiss: () => void;

  const query = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const create = async (): Promise<void> => {
    fixture = TestBed.createComponent(YearRecapContainer);
    await fixture.whenStable();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    dataAccess.loadRecap.mockResolvedValue(RECAP);
    handOff.installedApps.mockResolvedValue(['instagram-story']);
    handOff.canShareFiles.mockReturnValue(true);
    createModal.mockImplementation(async () => {
      const dismissed = new Promise<void>((resolve) => (dismiss = resolve));

      return {
        present: vi.fn().mockResolvedValue(undefined),
        dismiss: (): void => dismiss(),
        onDidDismiss: (): Promise<void> => dismissed,
      };
    });
    TestBed.configureTestingModule({
      imports: [
        YearRecapContainer,
        TranslocoTestingModule.forRoot({ langs: { en: {} } }),
      ],
      providers: [
        { provide: YearRecapDataAccessService, useValue: dataAccess },
        { provide: NavController, useValue: { navigateBack } },
        { provide: ModalController, useValue: { create: createModal } },
        { provide: ShareImageHandOffService, useValue: handOff },
      ],
    });
  });

  it('plays the recap and counts it', async () => {
    await create();

    expect(query('[data-testid="year-recap"]')).not.toBeNull();
    expect(dataAccess.trackOpened).toHaveBeenCalledWith(1);
    expect(dataAccess.trackFinished).toHaveBeenCalledTimes(1);

    query('[data-testid="year-recap-close"]')?.click();
    expect(navigateBack).toHaveBeenCalledWith(['home']);
  });

  it('goes home while no recap is open', async () => {
    dataAccess.loadRecap.mockResolvedValue(undefined);

    await create();

    expect(navigateBack).toHaveBeenCalledWith(['home']);
    expect(dataAccess.trackOpened).not.toHaveBeenCalled();
  });

  it('offers to try again after a failure', async () => {
    dataAccess.loadRecap.mockRejectedValueOnce(new Error('offline'));
    await create();
    expect(query('[role="alert"]')).not.toBeNull();

    query('[data-testid="year-recap-retry"]')?.click();
    await fixture.whenStable();

    expect(query('[data-testid="year-recap"]')).not.toBeNull();
  });

  it('stops while another page is in front', async () => {
    await create();
    const stopped = (): boolean | undefined =>
      query('[data-testid="year-recap"]')?.classList.contains('stage--stopped');

    fixture.componentInstance.ionViewWillLeave();
    await fixture.whenStable();
    expect(stopped()).toBe(true);

    fixture.componentInstance.ionViewDidEnter();
    await fixture.whenStable();
    expect(stopped()).toBe(false);
    expect(FirebaseAnalytics.setCurrentScreen).toHaveBeenCalledWith({
      screenName: 'Year recap',
    });
  });

  describe('sharing a slide', () => {
    const IMAGE = new Blob(['image']);
    const stopped = (): boolean | undefined =>
      query('[data-testid="year-recap"]')?.classList.contains('stage--stopped');
    const open = async (): Promise<Record<string, () => unknown>> => {
      await create();
      query('[data-testid="year-recap-share"]')?.click();
      await vi.waitFor(() => expect(createModal).toHaveBeenCalled());
      await fixture.whenStable();

      return createModal.mock.lastCall?.[0].componentProps;
    };

    it('stops the slides until the share screen is closed', async () => {
      const props = await open();
      expect(stopped()).toBe(true);

      // A second tap opens no second screen.
      query('[data-testid="year-recap-share"]')?.click();
      await fixture.whenStable();
      expect(createModal).toHaveBeenCalledTimes(1);

      (props['closed'] as unknown as { emit(): void }).emit();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(stopped()).toBe(false);
      });
    });

    it('offers the same places as for a Bite', async () => {
      expect((await open())['choices']()).toEqual([
        'instagram-story',
        'share-image',
        'save-image',
      ]);
    });

    it('can always save the image', async () => {
      handOff.installedApps.mockResolvedValue([]);
      handOff.canShareFiles.mockReturnValue(false);

      expect((await open())['choices']()).toEqual(['save-image']);
    });

    it.each([
      ['save-image', 'save', 'save', 'save'],
      ['share-image', 'share', 'share', 'share_image'],
      ['instagram-story', 'openApp', 'open_app', 'instagram_story'],
      // The app did not open, and the share sheet took the image.
      ['instagram-story', 'openApp', 'share', 'share_image'],
    ] as const)(
      'hands the image over for %s by %s, and counts %s',
      async (choice, method, action, target) => {
        const props = await open();
        const handOver = props['handOver']() as (
          choice: string,
          image: Blob,
        ) => Promise<void>;

        await handOver(choice, IMAGE);

        const args = handOff[method].mock.lastCall ?? [];
        expect(args).toEqual(
          expect.arrayContaining([IMAGE, 'bitetribe-2026-tribe.jpg']),
        );
        const report = args.at(-1);
        report({ action, failure: 'cancelled' });
        expect(dataAccess.trackShared).not.toHaveBeenCalled();
        report({ action });
        expect(dataAccess.trackShared).toHaveBeenCalledWith('tribe', target);
      },
    );
  });
});
