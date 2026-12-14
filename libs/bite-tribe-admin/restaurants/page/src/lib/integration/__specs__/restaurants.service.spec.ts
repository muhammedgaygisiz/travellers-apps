import { TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import {
  AdminRestaurantCandidate,
  RestaurantsDataAccessService,
} from 'bite-tribe-admin/restaurants-data-access';
import { RestaurantsService } from '../restaurants.service';
import type { Mock, Mocked } from 'vitest';

vi.mock('bite-tribe-admin/restaurants-data-access');

/**
 * Both entry points into the new-restaurant form. They came from the business
 * dashboard service with issue #1473; the assertions came with them.
 */
describe('RestaurantsService', () => {
  let service: RestaurantsService;
  let dataAccessMock: Mocked<RestaurantsDataAccessService>;
  let navControllerMock: { navigateForward: Mock };

  beforeEach(() => {
    dataAccessMock = {
      restaurantCandidatesValue: vi.fn().mockReturnValue([]),
      restaurantCandidatesHasMore: vi.fn().mockReturnValue(false),
      restaurantCandidatesPageNumber: vi.fn().mockReturnValue(1),
      restaurantCandidatesLoading: vi.fn().mockReturnValue(false),
      showNextCandidatePage: vi.fn(),
      showPreviousCandidatePage: vi.fn(),
      bitePlacesValue: vi.fn().mockReturnValue([]),
      selectRestaurantToCreate: vi.fn(),
      logout: vi.fn(),
    } as unknown as Mocked<RestaurantsDataAccessService>;

    navControllerMock = { navigateForward: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        RestaurantsService,
        { provide: RestaurantsDataAccessService, useValue: dataAccessMock },
        { provide: NavController, useValue: navControllerMock },
      ],
    });

    service = TestBed.inject(RestaurantsService);
  });

  describe('candidateClicked', () => {
    it('should select a prefilled unsaved restaurant with candidate Bite evidence', () => {
      const candidate = {
        id: 'candidate-1',
        name: 'Pizza Palace',
        position: { latitude: 46.948, longitude: 7.4474 },
        biteIds: ['bite-1'],
        bites: [{ id: 'bite-1', name: 'Margherita' }],
      } as AdminRestaurantCandidate;

      service.candidateClicked(candidate);

      expect(dataAccessMock.selectRestaurantToCreate).toHaveBeenCalledWith({
        id: '',
        name: 'Pizza Palace',
        position: { latitude: 46.948, longitude: 7.4474 },
        restaurantCandidateId: 'candidate-1',
        biteIds: ['bite-1'],
        bites: [{ id: 'bite-1', name: 'Margherita' }],
        unsaved: true,
      });
    });

    it('should navigate forward to new-restaurant', () => {
      service.candidateClicked({
        name: 'Pizza Palace',
        position: { latitude: 46.948, longitude: 7.4474 },
      } as AdminRestaurantCandidate);

      expect(navControllerMock.navigateForward).toHaveBeenCalledWith([
        'new-restaurant',
      ]);
    });
  });

  describe('candidate pages', () => {
    it('should page forward and back through the data access', () => {
      service.nextCandidatesPage();
      service.previousCandidatesPage();

      expect(dataAccessMock.showNextCandidatePage).toHaveBeenCalledTimes(1);
      expect(dataAccessMock.showPreviousCandidatePage).toHaveBeenCalledTimes(1);
    });
  });

  describe('placeClicked', () => {
    it('should select an unsaved restaurant carrying the place name and its Bites', () => {
      service.placeClicked({
        place: 'Pizza Palace',
        biteIds: ['bite-1', 'bite-2'],
      });

      expect(dataAccessMock.selectRestaurantToCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Pizza Palace',
          biteIds: ['bite-1', 'bite-2'],
          unsaved: true,
        }),
      );
    });

    it('should navigate forward to new-restaurant', () => {
      service.placeClicked({ place: 'Pizza Palace', biteIds: [] });

      expect(navControllerMock.navigateForward).toHaveBeenCalledWith([
        'new-restaurant',
      ]);
    });
  });

  describe('logout', () => {
    it('should log out through data access', () => {
      service.logout();

      expect(dataAccessMock.logout).toHaveBeenCalled();
    });
  });
});
