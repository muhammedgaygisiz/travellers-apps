/* eslint-disable @typescript-eslint/no-empty-function */
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { YourTribeService } from 'bite-tribe/store';
import type { Bite, FollowSuggestion } from 'model';
import { addNecessaryIcons, PATH } from 'utils';
import { BiteTribeHomeComponent } from '../../components/page/home.component';
import { HomeService } from '../home.service';
import { YourTribeContainer } from '../your-tribe.container';

jest.mock('@capacitor-firebase/analytics');

addNecessaryIcons();

const ana: FollowSuggestion = {
  userId: 'ana',
  displayName: 'Ana',
  biteCount: 3,
  reason: 'nearby',
};

describe(YourTribeContainer.name, () => {
  let fixture: ComponentFixture<YourTribeContainer>;
  const bites = signal<Bite[]>([]);
  const isEmpty = signal(false);
  const tribe = {
    bites,
    isEmpty,
    isLoading: signal(false),
    failed: signal(false),
    sorting: signal('distance'),
    setSorting: jest.fn(),
    reload: jest.fn(),
  };
  const service = {
    userId: signal('me'),
    isAuthenticated: signal(true),
    hasErrorLoadingGpsPosition: signal(false),
    locationPermissionState: signal(undefined),
    followSuggestionsList: signal<FollowSuggestion[]>([ana]),
    followSuggestionsLoading: signal(false),
    followSuggestionsPending: signal<ReadonlySet<string>>(new Set()),
    requestFollowSuggestions: jest.fn(),
    followSuggestion: jest.fn().mockResolvedValue(true),
    trackFollowSuggestionsShown: jest.fn(),
    openSuggestedProfile: jest.fn(),
    openMapView: jest.fn(),
    retryBiteImageUpload: (): void => {},
    logout: (): void => {},
    likeButtonClicked: (): void => {},
    biteClicked: (): void => {},
    onMenuNavigate: (): void => {},
    closeGpsError: (): void => {},
    enableLocation: (): void => {},
    rateNowClicked: (): void => {},
  };

  const home = (): BiteTribeHomeComponent =>
    fixture.debugElement.query(By.directive(BiteTribeHomeComponent))
      .componentInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    bites.set([]);
    isEmpty.set(false);

    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { 'your-tribe': 'Your tribe' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideIonicAngular(),
        { provide: HomeService, useValue: service },
        { provide: YourTribeService, useValue: tribe },
      ],
    });

    fixture = TestBed.createComponent(YourTribeContainer);
    fixture.detectChanges();
  });

  it('titles the page Your tribe with the count of its Bites', () => {
    bites.set([{ id: 'b1' } as Bite, { id: 'b2' } as Bite]);
    fixture.detectChanges();

    expect(home().title()).toBe('Your tribe');
    expect(home().titleCount()).toBe(2);
    expect(home().enableBackButton()).toBe(true);
  });

  it('shows the sort and Bitemap chips but no filters', () => {
    expect(home().showFilters()).toBe(false);
    expect(home().showSorting()).toBe(true);
    expect(home().showMap()).toBe(true);
    expect(home().sorting()).toBe('distance');
  });

  it('sorts the page by the chip', () => {
    home().sortingChange.emit('likes');

    expect(tribe.setSorting).toHaveBeenCalledWith('likes');
  });

  it('opens its own Bitemap', () => {
    home().openMapView.emit();

    expect(service.openMapView).toHaveBeenCalledWith(PATH.YOUR_TRIBE);
  });

  it('reads the timeline again on every visit', () => {
    fixture.componentInstance.ionViewWillEnter();

    expect(tribe.reload).toHaveBeenCalled();
  });

  it('offers nobody to follow while the tribe has Bites', () => {
    expect(home().followSuggestions()).toEqual([]);
    expect(service.requestFollowSuggestions).not.toHaveBeenCalled();
  });

  it('offers people to follow, undismissable, once the tribe is empty', () => {
    isEmpty.set(true);
    fixture.detectChanges();

    expect(service.requestFollowSuggestions).toHaveBeenCalled();
    expect(home().followSuggestions()).toEqual([ana]);
    expect(home().followSuggestionsDismissible()).toBe(false);
    expect(home().emptyMessageKey()).toBe('your-tribe-empty');
  });

  it('follows as the Your tribe surface and reads the timeline again', async () => {
    home().followSuggestion.emit(ana);
    await fixture.whenStable();

    expect(service.followSuggestion).toHaveBeenCalledWith(ana, 'your-tribe');
    expect(tribe.reload).toHaveBeenCalled();
  });

  it('reads nothing again when the follow did not go through', async () => {
    service.followSuggestion.mockResolvedValueOnce(false);

    home().followSuggestion.emit(ana);
    await fixture.whenStable();

    expect(tribe.reload).not.toHaveBeenCalled();
  });

  it('names its screen for analytics', () => {
    fixture.componentInstance.ionViewDidEnter();

    expect(FirebaseAnalytics.setCurrentScreen).toHaveBeenCalledWith({
      screenName: 'Your Tribe',
    });
  });

  it('counts the suggestions shown as the Your tribe surface', () => {
    home().followSuggestionsShown.emit(4);

    expect(service.trackFollowSuggestionsShown).toHaveBeenCalledWith(
      4,
      'your-tribe',
    );
  });
});
