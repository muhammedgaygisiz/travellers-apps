import { MarketPlaceContainerComponent } from '../market-place-container.component';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { getIonicConfig } from 'utils';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { of } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
};

describe(MarketPlaceContainerComponent.name, () => {
  let component: MarketPlaceContainerComponent;
  let fixture: ComponentFixture<MarketPlaceContainerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MarketPlaceContainerComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('ionViewDidEnter', () => {
    it('should set current screen to Market Place', () => {
      vi.spyOn(FirebaseAnalytics, 'setCurrentScreen');

      component.ionViewDidEnter();

      expect(FirebaseAnalytics.setCurrentScreen).toHaveBeenCalledWith({
        screenName: 'Market Place',
      });
    });
  });
});
