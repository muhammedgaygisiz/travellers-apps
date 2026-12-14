import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RestaurantContainer } from '../restaurant-container.component';
import { provideIonicAngular } from '@ionic/angular';
import { RestaurantService } from '../restaurant.service';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
};

describe(RestaurantContainer.name, () => {
  let component: RestaurantContainer;
  let fixture: ComponentFixture<RestaurantContainer>;
  const logEventMock = vi.fn();

  beforeEach(() => {
    logEventMock.mockClear();

    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        {
          provide: RestaurantService,
          useValue: {},
        },
        { provide: TranslocoService, useValue: MockTranslocoService },
        { provide: AnalyticsService, useValue: { logEvent: logEventMock } },
      ],
    });

    fixture = TestBed.createComponent(RestaurantContainer);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should set current screen on ionViewDidEnter', async () => {
    const { FirebaseAnalytics } = await import('@capacitor-firebase/analytics');
    FirebaseAnalytics.setCurrentScreen = vi.fn();

    component.ionViewDidEnter();

    expect(FirebaseAnalytics.setCurrentScreen).toHaveBeenCalledWith({
      screenName: 'Restaurant',
    });
  });

  it('should log the restaurant_viewed event as verified on ionViewDidEnter', () => {
    component.ionViewDidEnter();

    expect(logEventMock).toHaveBeenCalledWith(AnalyticsEvent.RestaurantViewed, {
      verified: true,
    });
  });
});
