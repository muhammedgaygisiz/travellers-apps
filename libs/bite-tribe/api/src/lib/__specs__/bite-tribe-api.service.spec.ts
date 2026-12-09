import { inject, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { BiteTribeApiService } from '../bite-tribe-api.service';
import { ReviewApiService } from '../review-api/review-api.service';
import { RestaurantApiService } from '../restaurant-api/restaurant-api.service';
import { MenuApiService } from '../menu-api/menu-api.service';
import { LikeApiService } from '../like-api/like-api.service';
import { BucketlistApiService } from '../bucketlist-api/bucketlist-api.service';
import { ProfileApiService } from '../profile-api.service';
import { BiteApiService } from '../bite-api/bite-api.service';
import { SettingsApiService } from '../settings-api/settings-api.service';
import { ExchangeRatesApiService } from '../exchange-rates-api.service';
import { BiteTrailApiService } from '../bite-trail-api/bite-trail-api.service';
import { DietaryVoteApiService } from '../dietary-vote-api/dietary-vote-api.service';
import { of } from 'rxjs';
import { BiteTrail, Like } from 'model';
import { loadMobileVendorsNear } from '../restaurant-api/utils/load-mobile-vendors-near';

jest.mock('../restaurant-api/utils/load-mobile-vendors-near', () => ({
  loadMobileVendorsNear: jest.fn(),
}));

class ReviewApiMock {
  reviewsByBiteId = jest.fn();
  saveNewReview = jest.fn();
  updateReview = jest.fn();
  deleteReview = jest.fn();
  reportReview = jest.fn();
}

class RestaurantApiMock {
  loadRestaurantById = jest.fn();
  saveNewRestaurant = jest.fn();
  saveRestaurantImage = jest.fn();
  saveSocialMediaLinksForRestaurant = jest.fn();
  saveGenderNeutralRestroomForRestaurant = jest.fn();
  saveCategoriesForRestaurant = jest.fn();
  saveCurrentPositionForRestaurant = jest.fn();
  saveDietaryStatementsForRestaurant = jest.fn();
  photoVerdict$ = jest.fn();
}

class MenuApiMock {
  loadMenu = jest.fn();
  loadBitesForRestaurant = jest.fn();
  listUnlinkedBitesForRestaurant = jest.fn();
  linkBiteToRestaurant = jest.fn();
  dismissUnlinkedBite = jest.fn();
  saveMenu = jest.fn();
  saveMenuDietaryLabels = jest.fn();
  requestDietaryLabelRestoration = jest.fn();
  uploadDietaryEvidence = jest.fn();
  dietaryEvidenceVerdict$ = jest.fn();
}

class LikeApiMock {
  saveLike = jest.fn();
  removeLike = jest.fn();
  loadLikesForBites = jest.fn();
}

class BucketlistApiMock {
  saveBiteIdToBucketList = jest.fn();
  createBucketListAndSaveBiteIdToBucketList = jest.fn();
  removeBiteFromBucketlist = jest.fn();
  createBucketList = jest.fn();
  loadBucketlistsByUserId = jest.fn();
  deleteBucketlist = jest.fn();
  updateBucketlistName = jest.fn();
}

class ProfileApiMock {
  publicProfile$ = of(null);
  saveUser = jest.fn();
  updateUser = jest.fn();
  claimDisplayName = jest.fn();
  checkDisplayNameAvailability = jest.fn();
  getUserByBiteId = jest.fn();
  getUserById = jest.fn();
  followUser = jest.fn();
  followsAnyone = jest.fn();
  unfollowUser = jest.fn();
  blockUser = jest.fn();
  unblockUser = jest.fn();
  reportUser = jest.fn();
  fetchBlockedUserIds = jest.fn();
  getTotalNumberOfUsers = jest.fn();
  fetchFollowers = jest.fn();
  fetchFollowing = jest.fn();
  isCurrentUserFollowing = jest.fn();
  isFollowedByCurrentUser = jest.fn();
  followRequestPending = jest.fn();
  requestFollow = jest.fn();
  withdrawFollowRequest = jest.fn();
  countPendingFollowRequests = jest.fn();
  fetchFollowersWithDetails = jest.fn();
  fetchFollowingWithDetails = jest.fn();
}

class BiteApiMock {
  loadBitesByLocation = jest.fn();
  loadBitesByUser = jest.fn();
  hasBitesByUser = jest.fn();
  loadBiteById = jest.fn();
  saveNewBite = jest.fn();
  saveEditedBite = jest.fn();
  deleteBite = jest.fn();
  loadBitesByBucketlist = jest.fn();
  latestBites$ = jest.fn();
  loadTimelineBites = jest.fn().mockResolvedValue([]);
  loadTimeline = jest.fn().mockResolvedValue([]);
  markTimelineBiteViewed = jest.fn().mockResolvedValue(undefined);
  getTotalNumberOfBites = jest.fn();
  uploadImage = jest.fn();
  setImageStatus = jest.fn();
  reportBite = jest.fn();
  removeSelfFromBiteTags = jest.fn();
  findLocalImage = jest.fn();
  uploadImageFromLocalFile = jest.fn();
  saveBitePhotoPosition = jest.fn();
  loadBitePhotoPosition = jest.fn();
}

class SettingsApiMock {
  loadSettingsByUserId = jest.fn();
  saveSettings = jest.fn();
}

class ExchangeRatesApiMock {
  getExchangeRates = jest.fn();
}

class DietaryVoteApiMock {
  voteDietaryLabel = jest.fn().mockResolvedValue({ status: 'saved' });
  tallies$ = jest.fn().mockReturnValue(of({}));
  loadOwnVotes = jest.fn().mockResolvedValue({});
}

class BiteTrailApiMock {
  createBiteTrail = jest.fn().mockResolvedValue(undefined);
  updateBiteTrail = jest.fn().mockResolvedValue(undefined);
  uploadPhoto = jest.fn().mockResolvedValue(undefined);
  photoVerdict$ = jest.fn();
}

describe(BiteTribeApiService.name, () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        BiteTribeApiService,
        { provide: ReviewApiService, useClass: ReviewApiMock },
        { provide: RestaurantApiService, useClass: RestaurantApiMock },
        { provide: MenuApiService, useClass: MenuApiMock },
        { provide: LikeApiService, useClass: LikeApiMock },
        { provide: BucketlistApiService, useClass: BucketlistApiMock },
        { provide: ProfileApiService, useClass: ProfileApiMock },
        { provide: BiteApiService, useClass: BiteApiMock },
        { provide: SettingsApiService, useClass: SettingsApiMock },
        { provide: ExchangeRatesApiService, useClass: ExchangeRatesApiMock },
        { provide: BiteTrailApiService, useClass: BiteTrailApiMock },
        { provide: DietaryVoteApiService, useClass: DietaryVoteApiMock },
        provideMockStore(),
      ],
    }).compileComponents();
  });

  it('should create the service', inject(
    [BiteTribeApiService],
    (service: BiteTribeApiService) => {
      expect(service).toBeTruthy();
    },
  ));

  /** GitHub issue #2343. */
  it('loads the mobile vendors standing near a position', inject(
    [BiteTribeApiService],
    async (service: BiteTribeApiService) => {
      const vendors = [{ id: 'taco', name: 'Taco Rueda', mobile: true }];
      jest.mocked(loadMobileVendorsNear).mockResolvedValue(vendors as never);
      const center = { latitude: 50.94, longitude: 6.96 };

      await expect(service.loadMobileVendorsNear(center, 10_000)).resolves.toBe(
        vendors,
      );
      expect(loadMobileVendorsNear).toHaveBeenCalledWith(center, 10_000);
    },
  ));

  /** GitHub issue #2344. */
  it("reads a vendor's linked Bites with the visibility of any Bite list", inject(
    [BiteTribeApiService, MenuApiService],
    async (service: BiteTribeApiService, menuApi: MenuApiService) => {
      jest.mocked(menuApi.loadBitesForRestaurant).mockResolvedValue([
        { id: 'listed', userId: 'leela', imageStatus: 'uploaded' },
        { id: 'hidden', userId: 'leela', imageStatus: 'pending' },
        { id: 'own-hidden', userId: 'me', imageStatus: 'pending' },
        { id: 'blocked', userId: 'troll', imageStatus: 'uploaded' },
      ] as never);

      const bites = await service.loadLinkedRestaurantBites('truck', 'me', [
        'troll',
      ]);

      expect(menuApi.loadBitesForRestaurant).toHaveBeenCalledWith('truck');
      expect(bites.map((bite) => bite.id)).toEqual(['listed', 'own-hidden']);
    },
  ));

  describe('settings$', () => {
    const classListSpy = jest.spyOn(
      document.documentElement.classList,
      'toggle',
    );

    beforeEach(() => classListSpy.mockClear());

    it('should call loadSettingsByUserId', inject(
      [BiteTribeApiService, SettingsApiService],
      async (
        service: BiteTribeApiService,
        settingsApiService: SettingsApiService,
      ) => {
        const loadSettingsByUserIdSpy = jest
          .spyOn(settingsApiService, 'loadSettingsByUserId')
          .mockReturnValue(Promise.resolve({ theme: 'dark' } as any));

        const settings = await service.loadSettings();

        expect(loadSettingsByUserIdSpy).toHaveBeenCalledTimes(1);
        expect(settings).toEqual({ theme: 'dark' });
      },
    ));
  });

  describe('getExchangeRates', () => {
    it('should call getExchangeRates on ExchangeRatesApiService', inject(
      [BiteTribeApiService, ExchangeRatesApiService],
      (
        service: BiteTribeApiService,
        exchangeRatesApiService: ExchangeRatesApiService,
      ) => {
        const getExchangeRatesSpy = jest
          .spyOn(exchangeRatesApiService, 'getExchangeRates')
          .mockReturnValue(Promise.resolve({ USD: 1, EUR: 0.85 }));
        service.getExchangeRates();
        expect(getExchangeRatesSpy).toHaveBeenCalledTimes(1);
      },
    ));
  });

  /** Diners' votes on dietary labels (GitHub issue #2197). */
  describe('dietary votes', () => {
    it('passes the dispute, the counts and the own disputes through', inject(
      [BiteTribeApiService, DietaryVoteApiService],
      async (service: BiteTribeApiService, votes: DietaryVoteApiMock) => {
        const request = {
          target: { type: 'bite', biteId: 'b1' },
          label: 'vegan',
          vote: 'dispute',
          reason: 'animal-product',
        } as const;

        await service.voteDietaryLabel(request);
        service.dietaryLabelTallies$('bite__b1');
        await service.loadOwnDietaryVotes('bite__b1', 'u1');

        expect(votes.voteDietaryLabel).toHaveBeenCalledWith(request);
        expect(votes.tallies$).toHaveBeenCalledWith('bite__b1');
        expect(votes.loadOwnVotes).toHaveBeenCalledWith('bite__b1', 'u1');
      },
    ));
  });

  describe('reportBite', () => {
    it('should call reportBite on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const spy = jest
          .spyOn(biteApiService, 'reportBite')
          .mockResolvedValue({ reported: true });

        await expect(service.reportBite('bite-id', 'spam')).resolves.toEqual({
          reported: true,
        });
        expect(spy).toHaveBeenCalledWith('bite-id', 'spam');
      },
    ));
  });

  describe('reportReview', () => {
    it('should call reportReview on ReviewApiService', inject(
      [BiteTribeApiService, ReviewApiService],
      async (
        service: BiteTribeApiService,
        reviewApiService: ReviewApiService,
      ) => {
        const spy = jest
          .spyOn(reviewApiService, 'reportReview')
          .mockResolvedValue({ reported: false });

        await expect(service.reportReview('reply-1', 'hate')).resolves.toEqual({
          reported: false,
        });
        expect(spy).toHaveBeenCalledWith('reply-1', 'hate');
      },
    ));
  });

  it('reads the timeline Bites through BiteApiService', inject(
    [BiteTribeApiService, BiteApiService],
    async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
      await service.timelineBites();

      expect(biteApiService.loadTimelineBites).toHaveBeenCalled();
    },
  ));

  it('reads the timeline and marks a Bite opened through BiteApiService', inject(
    [BiteTribeApiService, BiteApiService],
    async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
      await service.timeline();
      await service.markTimelineBiteViewed('b1', '2026-12-08T10:00:00.000Z');

      expect(biteApiService.loadTimeline).toHaveBeenCalled();
      expect(biteApiService.markTimelineBiteViewed).toHaveBeenCalledWith(
        'b1',
        '2026-12-08T10:00:00.000Z',
      );
    },
  ));

  describe('the photo position', () => {
    const position = { latitude: 36.74, longitude: -5.16 };

    it('is saved through BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        await service.saveBitePhotoPosition('bite-id', position);

        expect(biteApiService.saveBitePhotoPosition).toHaveBeenCalledWith(
          'bite-id',
          position,
        );
      },
    ));

    it('is loaded through BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        jest
          .mocked(biteApiService.loadBitePhotoPosition)
          .mockResolvedValue(position);

        await expect(service.loadBitePhotoPosition('bite-id')).resolves.toEqual(
          position,
        );
      },
    ));
  });

  describe('removeSelfFromBiteTags', () => {
    it('should call removeSelfFromBiteTags on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const spy = jest
          .spyOn(biteApiService, 'removeSelfFromBiteTags')
          .mockResolvedValue(undefined);

        await service.removeSelfFromBiteTags('bite-id');

        expect(spy).toHaveBeenCalledWith('bite-id');
      },
    ));
  });

  describe('findLocalBiteImage', () => {
    it('should call findLocalImage on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const spy = jest
          .spyOn(biteApiService, 'findLocalImage')
          .mockResolvedValue(undefined);

        service.findLocalBiteImage('bite-id');

        expect(spy).toHaveBeenCalledWith('bite-id');
      },
    ));
  });

  describe('uploadBiteImageFromLocalFile', () => {
    it('should call uploadImageFromLocalFile on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const spy = jest
          .spyOn(biteApiService, 'uploadImageFromLocalFile')
          .mockResolvedValue(undefined);
        const callback = jest.fn();

        service.uploadBiteImageFromLocalFile(
          'bite-id',
          'file:///x.jpg',
          callback,
        );

        expect(spy).toHaveBeenCalledWith('bite-id', 'file:///x.jpg', callback);
      },
    ));
  });

  describe('setBiteImageStatus', () => {
    it('should call setImageStatus on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const setImageStatusSpy = jest
          .spyOn(biteApiService, 'setImageStatus')
          .mockResolvedValue(undefined);

        service.setBiteImageStatus('bite-id', 'failed');

        expect(setImageStatusSpy).toHaveBeenCalledWith('bite-id', 'failed');
      },
    ));
  });

  describe('saveNewReview', () => {
    it('should call saveNewReview on ReviewApiService', inject(
      [BiteTribeApiService, ReviewApiService],
      (service: BiteTribeApiService, reviewApiService: ReviewApiService) => {
        const saveNewReviewSpy = jest.spyOn(reviewApiService, 'saveNewReview');
        const reviewData = { biteId: 'bite-id', review: 'Great!' };
        service.saveNewReview(reviewData);
        expect(saveNewReviewSpy).toHaveBeenCalledWith(reviewData);
      },
    ));
  });

  describe('updateReview', () => {
    it('should call updateReview on ReviewApiService', inject(
      [BiteTribeApiService, ReviewApiService],
      (service: BiteTribeApiService, reviewApiService: ReviewApiService) => {
        const updateReviewSpy = jest.spyOn(reviewApiService, 'updateReview');
        const edit = {
          reviewId: 'review-1',
          biteId: 'bite-id',
          review: 'Edited',
        };
        service.updateReview(edit);
        expect(updateReviewSpy).toHaveBeenCalledWith(edit);
      },
    ));
  });

  describe('reviewsByBiteId', () => {
    it('should call reviewsByBiteId on ReviewApiService', inject(
      [BiteTribeApiService, ReviewApiService],
      (service: BiteTribeApiService, reviewApiService: ReviewApiService) => {
        const reviewsByBiteIdSpy = jest
          .spyOn(reviewApiService, 'reviewsByBiteId')
          .mockResolvedValue([]);
        const biteId = 'bite-id';
        service.reviewsByBiteId(biteId);
        expect(reviewsByBiteIdSpy).toHaveBeenCalledWith(biteId);
      },
    ));
  });

  describe('saveSocialMediaLinksForRestaurant', () => {
    it('should call saveSocialMediaLinksForRestaurant on RestaurantApiService', inject(
      [BiteTribeApiService, RestaurantApiService],
      (
        service: BiteTribeApiService,
        restaurantApiService: RestaurantApiService,
      ) => {
        const saveSocialMediaLinksForRestaurantSpy = jest.spyOn(
          restaurantApiService,
          'saveSocialMediaLinksForRestaurant',
        );
        const restaurantId = 'restaurant-id';
        const links = [
          { network: 'facebook', url: 'https://facebook.com/restaurant' },
        ];
        service.saveSocialMediaLinksForRestaurant(restaurantId, links);
        expect(saveSocialMediaLinksForRestaurantSpy).toHaveBeenCalledWith(
          restaurantId,
          links,
        );
      },
    ));
  });

  // GitHub issue #2141: the image check's verdict on a folder photo.
  describe('photo verdicts', () => {
    it('passes a restaurant on to RestaurantApiService', () => {
      const service = TestBed.inject(BiteTribeApiService);
      const restaurantApiService = TestBed.inject(RestaurantApiService);
      const verdict$ = of({ imageStatus: 'refused' as const });
      jest.mocked(restaurantApiService.photoVerdict$).mockReturnValue(verdict$);

      expect(service.restaurantPhotoVerdict$('restaurant-id', true)).toBe(
        verdict$,
      );
      expect(restaurantApiService.photoVerdict$).toHaveBeenCalledWith(
        'restaurant-id',
        true,
      );
    });

    it('passes a trail on to BiteTrailApiService', () => {
      const service = TestBed.inject(BiteTribeApiService);
      const biteTrailApiService = TestBed.inject(BiteTrailApiService);
      const verdict$ = of({ imageStatus: 'uploaded' as const, imagePath: 'p' });
      jest.mocked(biteTrailApiService.photoVerdict$).mockReturnValue(verdict$);

      expect(service.biteTrailPhotoVerdict$('trail-id')).toBe(verdict$);
      expect(biteTrailApiService.photoVerdict$).toHaveBeenCalledWith(
        'trail-id',
        undefined,
      );
    });

    it('passes a replaced trail photo on, waiting past pending (#2372)', () => {
      const service = TestBed.inject(BiteTribeApiService);
      const biteTrailApiService = TestBed.inject(BiteTrailApiService);

      service.biteTrailPhotoVerdict$('trail-id', { afterPending: true });

      expect(biteTrailApiService.photoVerdict$).toHaveBeenCalledWith(
        'trail-id',
        { afterPending: true },
      );
    });

    it('passes a trail edit and its photo on to BiteTrailApiService (#2372)', async () => {
      const service = TestBed.inject(BiteTribeApiService);
      const biteTrailApiService = TestBed.inject(BiteTrailApiService);
      const edit = {
        name: 'n',
        description: '',
        location: '',
        price: 0,
        currency: 'EUR',
        biteIds: ['b'],
      };

      await service.updateBiteTrail('trail-id', edit, { withPhoto: true });
      await service.uploadBiteTrailPhoto('trail-id', 'photo');

      expect(biteTrailApiService.updateBiteTrail).toHaveBeenCalledWith(
        'trail-id',
        edit,
        { withPhoto: true },
      );
      expect(biteTrailApiService.uploadPhoto).toHaveBeenCalledWith(
        'trail-id',
        'photo',
      );
    });
  });

  describe('saveCategoriesForRestaurant', () => {
    it('passes the categories and the mobile flag on to RestaurantApiService', () => {
      const service = TestBed.inject(BiteTribeApiService);
      const restaurantApiService = TestBed.inject(RestaurantApiService);

      service.saveCategoriesForRestaurant('restaurant-id', ['bar'], true);

      expect(
        restaurantApiService.saveCategoriesForRestaurant,
      ).toHaveBeenCalledWith('restaurant-id', ['bar'], true);
    });
  });

  /** See GitHub issue #2342. */
  describe('saveCurrentPositionForRestaurant', () => {
    it('passes the current position on to RestaurantApiService', () => {
      const service = TestBed.inject(BiteTribeApiService);
      const restaurantApiService = TestBed.inject(RestaurantApiService);
      const currentPosition = {
        latitude: 47.37,
        longitude: 8.54,
        mode: 'manual' as const,
        setAtTimestamp: 1,
        staleAtTimestamp: 2,
      };

      service.saveCurrentPositionForRestaurant(
        'restaurant-id',
        currentPosition,
      );

      expect(
        restaurantApiService.saveCurrentPositionForRestaurant,
      ).toHaveBeenCalledWith('restaurant-id', currentPosition);
    });
  });

  describe('saveDietaryStatementsForRestaurant', () => {
    it('passes the statements and note on to RestaurantApiService', () => {
      const service = TestBed.inject(BiteTribeApiService);
      const restaurantApiService = TestBed.inject(RestaurantApiService);

      service.saveDietaryStatementsForRestaurant('r', ['fully-kosher'], 'n');

      expect(
        restaurantApiService.saveDietaryStatementsForRestaurant,
      ).toHaveBeenCalledWith('r', ['fully-kosher'], 'n');
    });
  });

  describe('saveGenderNeutralRestroomForRestaurant', () => {
    it.each([true, false, undefined])(
      'passes %s on to RestaurantApiService',
      (genderNeutralRestroom) => {
        const service = TestBed.inject(BiteTribeApiService);
        const restaurantApiService = TestBed.inject(RestaurantApiService);

        service.saveGenderNeutralRestroomForRestaurant(
          'restaurant-id',
          genderNeutralRestroom,
        );

        expect(
          restaurantApiService.saveGenderNeutralRestroomForRestaurant,
        ).toHaveBeenCalledWith('restaurant-id', genderNeutralRestroom);
      },
    );
  });

  describe('saveNewRestaurant', () => {
    it('should call saveNewRestaurant on RestaurantApiService', inject(
      [BiteTribeApiService, RestaurantApiService],
      (
        service: BiteTribeApiService,
        restaurantApiService: RestaurantApiService,
      ) => {
        const saveNewRestaurantSpy = jest.spyOn(
          restaurantApiService,
          'saveNewRestaurant',
        );
        const restaurant = {
          id: 'restaurant-id',
          name: 'Test Restaurant',
        } as any;
        void service.saveNewRestaurant(restaurant);
        expect(saveNewRestaurantSpy).toHaveBeenCalledWith(restaurant);
      },
    ));
  });

  describe('loadRestaurant', () => {
    it('should call loadRestaurant on RestaurantApiService', inject(
      [BiteTribeApiService, RestaurantApiService],
      (
        service: BiteTribeApiService,
        restaurantApiService: RestaurantApiService,
      ) => {
        const loadRestaurantSpy = jest
          .spyOn(restaurantApiService, 'loadRestaurantById')
          .mockResolvedValue(undefined);
        const restaurantId = 'restaurant-id';
        service.loadRestaurant(restaurantId);
        expect(loadRestaurantSpy).toHaveBeenCalledWith(restaurantId);
      },
    ));
  });

  /** A mobile vendor's earlier Bites (issue #2346). */
  describe('earlier Bites of a mobile vendor', () => {
    it('passes the list, the link and the dismissal through to the menu api', inject(
      [BiteTribeApiService, MenuApiService],
      async (service: BiteTribeApiService, menuApi: MenuApiService) => {
        const request = { biteId: 'b1', restaurantId: 'truck' };
        jest
          .mocked(menuApi.listUnlinkedBitesForRestaurant)
          .mockResolvedValue([]);
        jest
          .mocked(menuApi.linkBiteToRestaurant)
          .mockResolvedValue({ ...request, candidateIds: [] });
        jest.mocked(menuApi.dismissUnlinkedBite).mockResolvedValue(request);

        await expect(
          service.listUnlinkedBitesForRestaurant('truck'),
        ).resolves.toEqual([]);
        await expect(service.linkBiteToRestaurant(request)).resolves.toEqual({
          ...request,
          candidateIds: [],
        });
        await expect(service.dismissUnlinkedBite(request)).resolves.toEqual(
          request,
        );
        expect(menuApi.listUnlinkedBitesForRestaurant).toHaveBeenCalledWith(
          'truck',
        );
        expect(menuApi.linkBiteToRestaurant).toHaveBeenCalledWith(request);
        expect(menuApi.dismissUnlinkedBite).toHaveBeenCalledWith(request);
      },
    ));
  });

  describe('saveMenu', () => {
    it('should call saveMenu on MenuApiService', inject(
      [BiteTribeApiService, MenuApiService],
      (service: BiteTribeApiService, menuApiService: MenuApiService) => {
        const saveMenuSpy = jest.spyOn(menuApiService, 'saveMenu');
        const menu = { id: 'menu-id', items: [] } as any;
        service.saveMenu(menu, 'restaurant-id');
        expect(saveMenuSpy).toHaveBeenCalledWith(menu, 'restaurant-id');
      },
    ));
  });

  describe('dietary label restoration (issue #2199)', () => {
    it('forwards the request, the upload and the verdict to MenuApiService', inject(
      [BiteTribeApiService, MenuApiService],
      (service: BiteTribeApiService, menuApiService: MenuApiService) => {
        const request = {
          restaurantId: 'r1',
          menuItemId: 'm1',
          label: 'vegan' as const,
          explanation: 'New supplier',
          withPhoto: false,
        };

        service.requestDietaryLabelRestoration(request);
        service.uploadDietaryEvidence('r1__m1__vegan', 'data:x');
        service.dietaryEvidenceVerdict$('r1__m1__vegan');

        expect(
          menuApiService.requestDietaryLabelRestoration,
        ).toHaveBeenCalledWith(request);
        expect(menuApiService.uploadDietaryEvidence).toHaveBeenCalledWith(
          'r1__m1__vegan',
          'data:x',
        );
        expect(menuApiService.dietaryEvidenceVerdict$).toHaveBeenCalledWith(
          'r1__m1__vegan',
        );
      },
    ));
  });

  describe('saveMenuDietaryLabels', () => {
    it('should call saveMenuDietaryLabels on MenuApiService', inject(
      [BiteTribeApiService, MenuApiService],
      (service: BiteTribeApiService, menuApiService: MenuApiService) => {
        const request = { restaurantId: 'r1', items: {} };
        service.saveMenuDietaryLabels(request);
        expect(menuApiService.saveMenuDietaryLabels).toHaveBeenCalledWith(
          request,
        );
      },
    ));
  });

  describe('loadMenu', () => {
    it('should call loadMenu on MenuApiService', inject(
      [BiteTribeApiService, MenuApiService],
      (service: BiteTribeApiService, menuApiService: MenuApiService) => {
        const loadMenuSpy = jest
          .spyOn(menuApiService, 'loadMenu')
          .mockResolvedValue(undefined);
        const menuId = 'menu-id';
        service.loadMenu(menuId);
        expect(loadMenuSpy).toHaveBeenCalledWith(menuId);
      },
    ));
  });

  describe('removeLike', () => {
    it('should call removeLike on LikeApiService', inject(
      [BiteTribeApiService, LikeApiService],
      (service: BiteTribeApiService, likeApiService: LikeApiService) => {
        const removeLikeSpy = jest.spyOn(likeApiService, 'removeLike');
        const like: Like = {
          userId: 'user-id',
          biteId: 'bite-id',
          likeType: 'thumbup',
          createdAt: '',
        };
        service.removeLike(like);
        expect(removeLikeSpy).toHaveBeenCalledWith(like);
      },
    ));
  });

  describe('saveLike', () => {
    it('should call saveLike on LikeApiService', inject(
      [BiteTribeApiService, LikeApiService],
      (service: BiteTribeApiService, likeApiService: LikeApiService) => {
        const saveLikeSpy = jest.spyOn(likeApiService, 'saveLike');
        const like = {
          likeType: 'like',
          biteId: 'bite-id',
          createdAt: 'date',
        } as unknown as Like;
        service.saveLike(like);
        expect(saveLikeSpy).toHaveBeenCalledWith(like);
      },
    ));
  });

  describe('createBucketList', () => {
    it('should call createBucketList on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const createBucketListSpy = jest.spyOn(
          bucketlistApiService,
          'createBucketList',
        );
        const bucketlistName = 'My Bucketlist';
        service.createBucketList(bucketlistName);
        expect(createBucketListSpy).toHaveBeenCalledWith(bucketlistName);
      },
    ));
  });

  describe('removeBiteFromBucketlist', () => {
    it('should call removeBiteFromBucketlist on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const removeBiteFromBucketlistSpy = jest.spyOn(
          bucketlistApiService,
          'removeBiteFromBucketlist',
        );
        const params = { bucketlistId: 'bucketlist-id', biteId: 'bite-id' };
        service.removeBiteFromBucketlist(params);
        expect(removeBiteFromBucketlistSpy).toHaveBeenCalledWith(params);
      },
    ));
  });

  describe('createBucketListAndSaveBiteIdToBucketList', () => {
    it('should call createBucketListAndSaveBiteIdToBucketList on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const createBucketListAndSaveBiteIdToBucketListSpy = jest.spyOn(
          bucketlistApiService,
          'createBucketListAndSaveBiteIdToBucketList',
        );
        const params = { bucketListName: 'My Bucketlist', biteId: 'bite-id' };
        service.createBucketListAndSaveBiteIdToBucketList(params);
        expect(
          createBucketListAndSaveBiteIdToBucketListSpy,
        ).toHaveBeenCalledWith(params);
      },
    ));
  });

  describe('saveBiteIdToBucketList', () => {
    it('should call saveBiteIdToBucketList on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const saveBiteIdToBucketListSpy = jest.spyOn(
          bucketlistApiService,
          'saveBiteIdToBucketList',
        );
        const params = { bucketListId: 'bucketlist-id', biteId: 'bite-id' };
        service.saveBiteIdToBucketList(params);
        expect(saveBiteIdToBucketListSpy).toHaveBeenCalledWith(params);
      },
    ));
  });

  describe('getUserByBiteId', () => {
    it('should call getUserByBiteId on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const getUserByBiteIdSpy = jest
          .spyOn(profileApiService, 'getUserByBiteId')
          .mockReturnValue(of(undefined) as any);
        const bite = { id: 'bite-id' } as any;
        service.getUserByBiteId(bite);
        expect(getUserByBiteIdSpy).toHaveBeenCalledWith(bite);
      },
    ));
  });

  describe('getUserById', () => {
    it('should call getUserById on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const getUserByIdSpy = jest
          .spyOn(profileApiService, 'getUserById')
          .mockReturnValue(Promise.resolve(undefined));
        const biteCreatorId = 'user-id';
        service.getUserById(biteCreatorId);
        expect(getUserByIdSpy).toHaveBeenCalledWith(biteCreatorId);
      },
    ));
  });

  describe('saveEditedBite', () => {
    it('should call saveEditedBite on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const saveEditedBiteSpy = jest.spyOn(biteApiService, 'saveEditedBite');
        const bite = { id: 'bite-id', content: 'Updated content' } as any;
        service.saveEditedBite(bite);
        expect(saveEditedBiteSpy).toHaveBeenCalledWith(bite);
      },
    ));
  });

  describe('saveNewBite', () => {
    it('should call saveNewBite on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const saveNewBiteSpy = jest.spyOn(biteApiService, 'saveNewBite');
        const bite = { content: 'New bite content' } as any;
        service.saveNewBite(bite);
        expect(saveNewBiteSpy).toHaveBeenCalledWith(bite);
      },
    ));
  });

  describe('uploadImage', () => {
    it('should call uploadImage on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const uploadImageSpy = jest.spyOn(biteApiService, 'uploadImage');
        const bite = { id: 'bite-id', content: 'Bite with image' } as any;
        const callbackFn = jest.fn();
        service.uploadImage(bite, callbackFn);
        expect(uploadImageSpy).toHaveBeenCalledWith(bite, callbackFn);
      },
    ));
  });

  describe('updateUser', () => {
    it('should call updateUser on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const updateUserSpy = jest.spyOn(profileApiService, 'updateUser');
        const publicUser = { id: 'user-id', name: 'Updated Name' } as any;
        service.updateUser(publicUser);
        expect(updateUserSpy).toHaveBeenCalledWith(publicUser, undefined);
      },
    ));
  });

  describe('saveUser', () => {
    it('should call saveUser on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const saveUserSpy = jest.spyOn(profileApiService, 'saveUser');
        service.saveUser();
        expect(saveUserSpy).toHaveBeenCalledWith(true);
      },
    ));
  });

  describe('claimDisplayName', () => {
    it('should call claimDisplayName on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const claimDisplayNameSpy = jest.spyOn(
          profileApiService,
          'claimDisplayName',
        );
        service.claimDisplayName('Foodie');
        expect(claimDisplayNameSpy).toHaveBeenCalledWith('Foodie');
      },
    ));
  });

  describe('checkDisplayNameAvailability', () => {
    it('should call checkDisplayNameAvailability on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const checkAvailabilitySpy = jest.spyOn(
          profileApiService,
          'checkDisplayNameAvailability',
        );
        service.checkDisplayNameAvailability('Foodie');
        expect(checkAvailabilitySpy).toHaveBeenCalledWith('Foodie');
      },
    ));
  });

  describe('saveSettings', () => {
    it('should call saveSettings on SettingsApiService', inject(
      [BiteTribeApiService, SettingsApiService],
      (
        service: BiteTribeApiService,
        settingsApiService: SettingsApiService,
      ) => {
        const saveSettingsSpy = jest.spyOn(settingsApiService, 'saveSettings');
        const settings = { theme: 'dark' } as any;
        service.saveSettings(settings);
        expect(saveSettingsSpy).toHaveBeenCalledWith(settings);
      },
    ));
  });

  describe('followUser', () => {
    it('should call followUser on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const followUserSpy = jest.spyOn(profileApiService, 'followUser');
        const user = { id: 'user-id', name: 'Test User' } as any;
        service.followUser(user);
        expect(followUserSpy).toHaveBeenCalledWith(user);
      },
    ));
  });

  describe('followsAnyone', () => {
    it('should call followsAnyone on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        jest.spyOn(profileApiService, 'followsAnyone').mockResolvedValue(false);

        await expect(service.followsAnyone()).resolves.toBe(false);
      },
    ));
  });

  describe('unfollowUser', () => {
    it('should call unfollowUser on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      (service: BiteTribeApiService, profileApiService: ProfileApiService) => {
        const unfollowUserSpy = jest.spyOn(profileApiService, 'unfollowUser');
        const user = { id: 'user-id', name: 'Test User' } as any;
        service.unfollowUser(user);
        expect(unfollowUserSpy).toHaveBeenCalledWith(user);
      },
    ));
  });

  // GitHub issue #2164.
  describe('follow request passthroughs', () => {
    it('should forward a request and its withdrawal to ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        jest
          .spyOn(profileApiService, 'requestFollow')
          .mockResolvedValue({ requested: true });
        jest
          .spyOn(profileApiService, 'withdrawFollowRequest')
          .mockResolvedValue({ withdrawn: true });

        await expect(service.requestFollow('owner-uid')).resolves.toEqual({
          requested: true,
        });
        await expect(
          service.withdrawFollowRequest('owner-uid'),
        ).resolves.toEqual({ withdrawn: true });
        expect(profileApiService.requestFollow).toHaveBeenCalledWith(
          'owner-uid',
        );
        expect(profileApiService.withdrawFollowRequest).toHaveBeenCalledWith(
          'owner-uid',
        );
      },
    ));

    it('should forward the pending request count (#2165)', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        jest
          .spyOn(profileApiService, 'countPendingFollowRequests')
          .mockResolvedValue(2);

        await expect(service.countPendingFollowRequests()).resolves.toBe(2);
      },
    ));
  });

  describe('block passthroughs', () => {
    it('should forward block, unblock and the block list to ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        const block = jest
          .spyOn(profileApiService, 'blockUser')
          .mockResolvedValue();
        const unblock = jest
          .spyOn(profileApiService, 'unblockUser')
          .mockResolvedValue();
        const list = jest
          .spyOn(profileApiService, 'fetchBlockedUserIds')
          .mockResolvedValue(['a']);

        await service.blockUser('a');
        await service.unblockUser('a');

        expect(block).toHaveBeenCalledWith('a');
        expect(unblock).toHaveBeenCalledWith('a');
        await expect(service.fetchBlockedUserIds()).resolves.toEqual(['a']);
        expect(list).toHaveBeenCalled();
      },
    ));

    it('should forward a profile report to ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        const report = jest
          .spyOn(profileApiService, 'reportUser')
          .mockResolvedValue({ reported: true });

        await expect(service.reportUser('a', 'harassment')).resolves.toEqual({
          reported: true,
        });
        expect(report).toHaveBeenCalledWith('a', 'harassment');
      },
    ));
  });

  describe('bitesByPosition', () => {
    it('should call loadBitesByLocation on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const loadBitesByLocationSpy = jest
          .spyOn(biteApiService, 'loadBitesByLocation')
          .mockReturnValue(Promise.resolve([]));
        const position = {
          coords: {
            latitude: 40.7128,
            longitude: -74.006,
            accuracy: 10,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
          timestamp: Date.now(),
        } as GeolocationPosition;
        service.bitesByPosition(position);
        expect(loadBitesByLocationSpy).toHaveBeenCalledWith(position);
      },
    ));
  });

  describe('bitesByUser', () => {
    it('should call loadBitesByUser on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const loadBitesByUserSpy = jest
          .spyOn(biteApiService, 'loadBitesByUser')
          .mockReturnValue(Promise.resolve([]));
        const user = 'user-id';
        service.bitesByUser(user);
        expect(loadBitesByUserSpy).toHaveBeenCalledWith(user);
      },
    ));
  });

  describe('hasBitesByUser', () => {
    it('should call hasBitesByUser on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      async (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        jest.spyOn(biteApiService, 'hasBitesByUser').mockResolvedValue(true);

        await expect(service.hasBitesByUser('user-id')).resolves.toBe(true);
        expect(biteApiService.hasBitesByUser).toHaveBeenCalledWith('user-id');
      },
    ));
  });

  describe('biteById', () => {
    it('should call loadBiteById on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const loadBiteByIdSpy = jest
          .spyOn(biteApiService, 'loadBiteById')
          .mockReturnValue(Promise.resolve({ id: 'bite-1' } as any));

        service.biteById('bite-1');
        expect(loadBiteByIdSpy).toHaveBeenCalledWith('bite-1');
      },
    ));
  });

  describe('bitesByBucketlist', () => {
    it('should call loadBitesByBucketlist on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const loadBitesByBucketlistSpy = jest
          .spyOn(biteApiService, 'loadBitesByBucketlist')
          .mockReturnValue(Promise.resolve([]));
        const bucketlist = {
          id: 'bucketlist-id',
          name: 'My Bucketlist',
        } as any;
        service.bitesByBucketlist(bucketlist);
        expect(loadBitesByBucketlistSpy).toHaveBeenCalledWith(bucketlist);
      },
    ));
  });

  describe('deleteBite', () => {
    it('should call deleteBite on BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const deleteBiteSpy = jest
          .spyOn(biteApiService, 'deleteBite')
          .mockReturnValue(Promise.resolve({} as any));
        const bite = { id: 'bite-id' } as any;
        service.deleteBite(bite);
        expect(deleteBiteSpy).toHaveBeenCalledWith(bite);
      },
    ));
  });

  describe('loadLikesForBites', () => {
    it('should call loadLikesForBites on LikeApiService', inject(
      [BiteTribeApiService, LikeApiService],
      (service: BiteTribeApiService, likeApiService: LikeApiService) => {
        const loadLikesForBitesSpy = jest
          .spyOn(likeApiService, 'loadLikesForBites')
          .mockReturnValue(Promise.resolve([]));
        const bites = [{ id: 'bite-id-1' }, { id: 'bite-id-2' }] as any;
        service.loadLikesForBites(bites, 'user1');
        expect(loadLikesForBitesSpy).toHaveBeenCalledWith(bites, 'user1');
      },
    ));
  });

  describe('restaurants', () => {
    it('should call loadRestaurantById on RestaurantApiService', inject(
      [BiteTribeApiService, RestaurantApiService],
      (
        service: BiteTribeApiService,
        restaurantApiService: RestaurantApiService,
      ) => {
        const loadRestaurantByIdSpy = jest
          .spyOn(restaurantApiService, 'loadRestaurantById')
          .mockReturnValue(Promise.resolve(undefined));
        const restaurantId = 'restaurant-id';
        service.restaurants(restaurantId);
        expect(loadRestaurantByIdSpy).toHaveBeenCalledWith(restaurantId);
      },
    ));
  });

  describe('menus', () => {
    it('should call loadMenu on MenuApiService', inject(
      [BiteTribeApiService, MenuApiService],
      (service: BiteTribeApiService, menuApiService: MenuApiService) => {
        const loadMenuSpy = jest
          .spyOn(menuApiService, 'loadMenu')
          .mockReturnValue(Promise.resolve(undefined));
        const menuId = 'menu-id';
        service.menus(menuId);
        expect(loadMenuSpy).toHaveBeenCalledWith(menuId);
      },
    ));
  });

  describe('loadBucketlistsByUserId', () => {
    it('should call loadBucketlistsByUserId on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const loadBucketlistsByUserIdSpy = jest
          .spyOn(bucketlistApiService, 'loadBucketlistsByUserId')
          .mockReturnValue(Promise.resolve([]));
        const uid = 'user-id';
        service.loadBucketlistsByUserId(uid);
        expect(loadBucketlistsByUserIdSpy).toHaveBeenCalledWith(uid);
      },
    ));
  });

  describe('deleteBucketlist', () => {
    it('should call deleteBucketlist on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const deleteBucketlistSpy = jest
          .spyOn(bucketlistApiService, 'deleteBucketlist')
          .mockReturnValue(Promise.resolve());
        const bucketlistId = 'bucketlist-id';
        service.deleteBucketlist(bucketlistId);
        expect(deleteBucketlistSpy).toHaveBeenCalledWith(bucketlistId);
      },
    ));
  });

  describe('updateBucketlistName', () => {
    it('should call updateBucketlistName on BucketlistApiService', inject(
      [BiteTribeApiService, BucketlistApiService],
      (
        service: BiteTribeApiService,
        bucketlistApiService: BucketlistApiService,
      ) => {
        const updateBucketlistNameSpy = jest
          .spyOn(bucketlistApiService, 'updateBucketlistName')
          .mockReturnValue(Promise.resolve());
        const bucketlistId = 'bucketlist-id';
        const name = 'Updated Bucketlist Name';
        service.updateBucketlistName(bucketlistId, name);
        expect(updateBucketlistNameSpy).toHaveBeenCalledWith(
          bucketlistId,
          name,
        );
      },
    ));
  });

  describe('latestBites$', () => {
    it('should return the latest-Bites listener of BiteApiService', inject(
      [BiteTribeApiService, BiteApiService],
      (service: BiteTribeApiService, biteApiService: BiteApiService) => {
        const latestBitesObservable = of([{ id: 'bite-id' }] as any);
        const latestBitesSpy = jest
          .spyOn(biteApiService, 'latestBites$')
          .mockReturnValue(latestBitesObservable);

        expect(service.latestBites$(5)).toBe(latestBitesObservable);
        expect(latestBitesSpy).toHaveBeenCalledWith(5);
      },
    ));
  });

  describe('fetchFollowMetadata', () => {
    it('should prefer the aggregate counts on the user document when present', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        const getUserByIdSpy = jest
          .spyOn(profileApiService, 'getUserById')
          .mockResolvedValue({
            userId: 'user-id',
            followersCount: 12,
            followingCount: 4,
          } as any);
        const isFollowedByCurrentUserSpy = jest
          .spyOn(profileApiService, 'isFollowedByCurrentUser')
          .mockResolvedValue(true);
        const followRequestPendingSpy = jest
          .spyOn(profileApiService, 'followRequestPending')
          .mockResolvedValue(false);
        const fetchFollowersSpy = jest.spyOn(
          profileApiService,
          'fetchFollowers',
        );
        const fetchFollowingSpy = jest.spyOn(
          profileApiService,
          'fetchFollowing',
        );

        const userId = 'user-id';
        const metadata = await service.fetchFollowMetadata(userId);

        expect(metadata).toEqual({
          followers: 12,
          following: 4,
          isFollowedByMe: true,
          isRequestedByMe: false,
        });
        expect(getUserByIdSpy).toHaveBeenCalledWith(userId);
        expect(isFollowedByCurrentUserSpy).toHaveBeenCalledWith(userId);
        expect(followRequestPendingSpy).toHaveBeenCalledWith(userId);
        // The aggregate path must not load the whole subcollections.
        expect(fetchFollowersSpy).not.toHaveBeenCalled();
        expect(fetchFollowingSpy).not.toHaveBeenCalled();
      },
    ));

    it('should fall back to counting the subcollections when the aggregates are missing', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        jest
          .spyOn(profileApiService, 'getUserById')
          .mockResolvedValue({ userId: 'user-id' } as any);
        const fetchFollowersSpy = jest
          .spyOn(profileApiService, 'fetchFollowers')
          .mockResolvedValue(['follower1', 'follower2'] as any);
        const fetchFollowingSpy = jest
          .spyOn(profileApiService, 'fetchFollowing')
          .mockResolvedValue(['following1'] as any);
        const isCurrentUserFollowingSpy = jest
          .spyOn(profileApiService, 'isCurrentUserFollowing')
          .mockReturnValue(Promise.resolve(true));
        jest
          .spyOn(profileApiService, 'followRequestPending')
          .mockResolvedValue(true);

        const userId = 'user-id';
        const metadata = await service.fetchFollowMetadata(userId);

        expect(metadata).toEqual({
          followers: 2,
          following: 1,
          isFollowedByMe: true,
          isRequestedByMe: true,
        });
        expect(fetchFollowersSpy).toHaveBeenCalledWith(userId);
        expect(fetchFollowingSpy).toHaveBeenCalledWith(userId);
        expect(isCurrentUserFollowingSpy).toHaveBeenCalledWith([
          'follower1',
          'follower2',
        ]);
      },
    ));
  });

  describe('fetchFollowersWithDetails', () => {
    it('should call fetchFollowersWithDetails on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        const fetchFollowersWithDetailsSpy = jest
          .spyOn(profileApiService, 'fetchFollowersWithDetails')
          .mockResolvedValue([] as any);

        const userId = 'user-id';
        await service.fetchFollowersWithDetails(userId);

        expect(fetchFollowersWithDetailsSpy).toHaveBeenCalledWith(userId);
      },
    ));
  });

  describe('fetchFollowingWithDetails', () => {
    it('should call fetchFollowingWithDetails on ProfileApiService', inject(
      [BiteTribeApiService, ProfileApiService],
      async (
        service: BiteTribeApiService,
        profileApiService: ProfileApiService,
      ) => {
        const fetchFollowingWithDetailsSpy = jest
          .spyOn(profileApiService, 'fetchFollowingWithDetails')
          .mockResolvedValue([] as any);

        const userId = 'user-id';
        await service.fetchFollowingWithDetails(userId);

        expect(fetchFollowingWithDetailsSpy).toHaveBeenCalledWith(userId);
      },
    ));
  });

  describe('createBiteTrail', () => {
    it('should delegate to BiteTrailApiService.createBiteTrail', inject(
      [BiteTribeApiService, BiteTrailApiService],
      async (
        service: BiteTribeApiService,
        biteTrailApiService: BiteTrailApiService,
      ) => {
        const trailData: Omit<
          BiteTrail,
          | 'id'
          | 'createdAt'
          | 'createdAtTimestamp'
          | 'updatedAt'
          | 'updatedAtTimestamp'
        > = {
          ownerId: 'org-1',
          ownerName: 'My Org',
          ownerImagePath: 'photo.jpg',
          name: 'My Trail',
          biteIds: [],
          imagePath: '',
          location: 'Berlin',
          description: 'A trail',
          price: 0,
          currency: 'EUR',
        };

        const createBiteTrailSpy = jest.spyOn(
          biteTrailApiService,
          'createBiteTrail',
        );

        await service.createBiteTrail(trailData);

        expect(createBiteTrailSpy).toHaveBeenCalledWith(trailData);
      },
    ));
  });

  describe('deleteReview', () => {
    it('should call deleteReview on ReviewApiService', inject(
      [BiteTribeApiService, ReviewApiService],
      (service: BiteTribeApiService, reviewApiService: ReviewApiService) => {
        const deleteReviewSpy = jest.spyOn(reviewApiService, 'deleteReview');
        const removal = { reviewId: 'review-1', biteId: 'bite-id' };
        service.deleteReview(removal);
        expect(deleteReviewSpy).toHaveBeenCalledWith(removal);
      },
    ));
  });
});
