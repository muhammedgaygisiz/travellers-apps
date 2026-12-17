import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { YearRecapDataAccessService } from 'bite-tribe/year-recap-data-access';
import { YearRecapContainer } from '../year-recap.container';

vi.mock('@capacitor-firebase/analytics', () => ({
  FirebaseAnalytics: { setCurrentScreen: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('bite-tribe/year-recap-data-access', () => ({
  YearRecapDataAccessService: class {},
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
  };
  const navigateBack = vi.fn();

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
    TestBed.configureTestingModule({
      imports: [
        YearRecapContainer,
        TranslocoTestingModule.forRoot({ langs: { en: {} } }),
      ],
      providers: [
        { provide: YearRecapDataAccessService, useValue: dataAccess },
        { provide: NavController, useValue: { navigateBack } },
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
});
