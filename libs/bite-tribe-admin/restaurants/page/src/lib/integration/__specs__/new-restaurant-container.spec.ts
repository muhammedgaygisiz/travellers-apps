import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons } from 'utils';
import { NewRestaurantContainer } from '../new-restaurant-container';
import { NewRestaurantService } from '../new-restaurant.service';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';

vi.mock('heic2any', () => vi.fn());
vi.mock('image-compression', () => ({
  compressFile: vi.fn((f: File) => Promise.resolve(f)),
}));

addNecessaryIcons();

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: { reRenderOnLangChange: vi.fn() },
  langChanges$: of(),
};

describe(NewRestaurantContainer.name, () => {
  let component: NewRestaurantContainer;
  let fixture: ComponentFixture<NewRestaurantContainer>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        {
          provide: NewRestaurantService,
          useValue: {
            restaurantToCreate: signal(undefined),
            googlePlaces: signal([]),
            googlePlacesLoading: signal(false),
            placeDetails: signal(undefined),
            placeDetailsLoading: signal(false),
            submitNewRestaurant: vi.fn(),
            biteClicked: vi.fn(),
            searchPrefillPlaces: vi.fn(),
            searchGooglePlaces: vi.fn(),
            loadPlaceDetails: vi.fn(),
          },
        },
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });

    fixture = TestBed.createComponent(NewRestaurantContainer);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
