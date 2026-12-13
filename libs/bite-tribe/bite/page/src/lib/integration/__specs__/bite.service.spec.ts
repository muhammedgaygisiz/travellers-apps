import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { BiteService } from '../bite.service';
import { LoadingController, NavController } from '@ionic/angular/standalone';
import { BiteDataAccessService } from 'bite-tribe/bite-data-access';
import { TranslocoService } from '@jsverse/transloco';
import { ToastService } from 'toast';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { CelebrationService } from 'celebration';
import { SoundsService } from 'sounds';
import type { Bite } from 'model';

const Mock = {
  navigateBack: jest.fn(),
  setEditedImage: jest.fn(),
  submitEditedBite: jest.fn(),
  submitNewBite: jest.fn(),
  navigateForward: jest.fn(),
  submitBite: jest.fn(),
  back: jest.fn(),
  setEditingBite: jest.fn(),
  clearCachedBite: jest.fn(),
  cachedBite: jest.fn(),
  biteValue: jest.fn(),
  getCurrencyByPosition: jest.fn(),
  currency: (): string => 'EUR',
  hasOwnBites: jest.fn(),
  markTriedOutInBucketlists: jest.fn(),
  generateDescription: jest.fn(),
  checkBiteContent: jest.fn(),
  withVendorLinkChecked: jest.fn(),
  refreshMobileVendorsNear: jest.fn(),
};

const LoadingMock = {
  create: jest.fn().mockResolvedValue({
    present: jest.fn().mockResolvedValue(undefined),
    dismiss: jest.fn().mockResolvedValue(undefined),
  }),
};

const ToastMock = {
  present: jest.fn().mockResolvedValue(undefined),
};

const TranslocoMock = {
  translate: jest.fn((key: string): string => key),
};

const AnalyticsMock = {
  logEvent: jest.fn(),
};

const CelebrationMock = {
  celebrate: jest.fn().mockResolvedValue(undefined),
};

const SoundsMock = {
  posted: jest.fn().mockResolvedValue(undefined),
};

describe('BiteService', () => {
  let service: BiteService;

  beforeEach(() => {
    jest.clearAllMocks();
    Mock.hasOwnBites.mockResolvedValue(true);
    Mock.checkBiteContent.mockResolvedValue('allowed');
    Mock.withVendorLinkChecked.mockImplementation(async (bite: Bite) => bite);
    Mock.cachedBite.mockReturnValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: BiteDataAccessService, useValue: Mock },
        { provide: NavController, useValue: Mock },
        { provide: Location, useValue: Mock },
        { provide: LoadingController, useValue: LoadingMock },
        { provide: ToastService, useValue: ToastMock },
        { provide: TranslocoService, useValue: TranslocoMock },
        { provide: AnalyticsService, useValue: AnalyticsMock },
        { provide: CelebrationService, useValue: CelebrationMock },
        { provide: SoundsService, useValue: SoundsMock },
      ],
    }).compileComponents();

    service = TestBed.inject<BiteService>(BiteService);
  });

  describe('submitNewBite', () => {
    it('should submit bite without id', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBite(newBite);

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        { name: 'Test Bite' },
        undefined,
      );
    });

    it('should call navigateBack to home', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBite(newBite);

      expect(Mock.navigateBack).toHaveBeenCalledWith(['home']);
    });

    it('should log the bite_created analytics event', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBite(newBite);

      expect(AnalyticsMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.BiteCreated,
        { entry_point: 'manual' },
      );
    });

    it('should keep the restaurant and dish of a menu-derived bite', async () => {
      const menuDerivedBite = {
        id: '',
        name: 'Amok Trey',
        place: 'Khmer Kitchen',
        restaurantId: 'restaurant-1',
        price: '5.50',
        currency: 'EUR',
      };

      await service.submitNewBite(menuDerivedBite);

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        {
          name: 'Amok Trey',
          place: 'Khmer Kitchen',
          restaurantId: 'restaurant-1',
          price: '5.50',
          currency: 'EUR',
        },
        undefined,
      );
    });
  });

  /** GitHub issue #2478. */
  describe('a Bite at a mobile vendor', () => {
    const truckBite = {
      id: '',
      name: 'Birria Taco',
      place: 'QA Taco Truck',
      restaurantId: 'qa-taco-truck',
    };

    it('posts unlinked when the vendor is unknown by now, with the dish link dropped', async () => {
      Mock.cachedBite.mockReturnValue({
        restaurantId: 'qa-taco-truck',
        menuItemId: 'birria',
      });
      Mock.withVendorLinkChecked.mockImplementation(async (bite: Bite) => ({
        ...bite,
        restaurantId: '',
      }));

      await service.submitNewBite(truckBite);

      expect(Mock.withVendorLinkChecked).toHaveBeenCalledWith({
        name: 'Birria Taco',
        place: 'QA Taco Truck',
        restaurantId: 'qa-taco-truck',
      });
      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        { name: 'Birria Taco', place: 'QA Taco Truck', restaurantId: '' },
        undefined,
      );
    });

    it('keeps the link and the dish when the vendor still stands somewhere', async () => {
      Mock.cachedBite.mockReturnValue({
        restaurantId: 'qa-taco-truck',
        menuItemId: 'birria',
      });

      await service.submitNewBite(truckBite);

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        expect.objectContaining({
          restaurantId: 'qa-taco-truck',
          menuItemId: 'birria',
        }),
        undefined,
      );
    });

    it('reads the vendors again on request', () => {
      service.refreshMobileVendorsNear();

      expect(Mock.refreshMobileVendorsNear).toHaveBeenCalled();
    });
  });

  /**
   * The photo position is stored where only the author can read it, so it
   * must never reach the Bite document every member can read (GitHub issue
   * #1290).
   */
  describe('the photo position', () => {
    const photoPosition = { latitude: 36.74, longitude: -5.16 };

    it('is handed on apart from a new Bite', async () => {
      await service.submitNewBite({
        id: '123',
        name: 'Test Bite',
        photoPosition,
      });

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        { name: 'Test Bite' },
        photoPosition,
      );
    });

    it('is handed on apart from an edited Bite, including its removal', async () => {
      await service.submitEditedBite({
        id: '123',
        name: 'Edited Bite',
        photoPosition: null,
      });

      expect(Mock.submitEditedBite).toHaveBeenCalledWith(
        { id: '123', name: 'Edited Bite' },
        null,
      );
    });
  });

  describe('submitNewBiteAndAddAnother', () => {
    it('should submit bite without id', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBiteAndAddAnother(newBite);

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        { name: 'Test Bite' },
        undefined,
      );
    });

    it('should stay on the create form', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBiteAndAddAnother(newBite);

      expect(Mock.navigateBack).not.toHaveBeenCalled();
    });

    it('should confirm the creation with a toast', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBiteAndAddAnother(newBite);

      expect(ToastMock.present).toHaveBeenCalledWith({
        messageKey: 'bite-created-successfully',
        outcome: 'success',
      });
    });

    it('should log the bite_created analytics event', async () => {
      const newBite = { id: '123', name: 'Test Bite' };
      await service.submitNewBiteAndAddAnother(newBite);

      expect(AnalyticsMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.BiteCreated,
        { entry_point: 'manual' },
      );
    });
  });

  describe('the first Bite', () => {
    const newBite = { id: '', name: 'Test Bite' };

    it.each([
      ['submitNewBite', 'submitNewBite'],
      ['submitNewBiteAndAddAnother', 'submitNewBiteAndAddAnother'],
    ] as const)(
      'celebrates in place of the ordinary toast through %s',
      async (_, submit) => {
        Mock.hasOwnBites.mockResolvedValue(false);

        await service[submit](newBite);

        expect(CelebrationMock.celebrate).toHaveBeenCalledTimes(1);
        expect(CelebrationMock.celebrate).toHaveBeenCalledWith('first-bite');
        expect(ToastMock.present).not.toHaveBeenCalled();
      },
    );

    it('asks before the create, which would count as a Bite', async () => {
      Mock.hasOwnBites.mockResolvedValue(false);
      Mock.submitNewBite.mockImplementationOnce(async () => {
        Mock.hasOwnBites.mockResolvedValue(true);
      });

      await service.submitNewBite(newBite);

      expect(CelebrationMock.celebrate).toHaveBeenCalledWith('first-bite');
    });

    it('shows the ordinary toast and no confetti for a later Bite', async () => {
      await service.submitNewBite(newBite);

      expect(CelebrationMock.celebrate).not.toHaveBeenCalled();
      expect(ToastMock.present).toHaveBeenCalledWith({
        messageKey: 'bite-created-successfully',
        outcome: 'success',
      });
    });

    it('does not celebrate when it cannot tell', async () => {
      Mock.hasOwnBites.mockResolvedValue(undefined);

      await service.submitNewBite(newBite);

      expect(CelebrationMock.celebrate).not.toHaveBeenCalled();
      expect(ToastMock.present).toHaveBeenCalledTimes(1);
    });

    it('celebrates nothing when the create fails', async () => {
      Mock.hasOwnBites.mockResolvedValue(false);
      Mock.submitNewBite.mockRejectedValueOnce(new Error('offline'));

      await expect(service.submitNewBite(newBite)).rejects.toThrow('offline');

      expect(CelebrationMock.celebrate).not.toHaveBeenCalled();
      expect(ToastMock.present).not.toHaveBeenCalled();
    });
  });

  describe('the posted sound', () => {
    const newBite = { id: '', name: 'Test Bite' };

    it.each([
      ['submitNewBite', 'submitNewBite'],
      ['submitNewBiteAndAddAnother', 'submitNewBiteAndAddAnother'],
    ] as const)(
      'plays once with the toast for a later Bite through %s',
      async (_, submit) => {
        await service[submit](newBite);

        expect(SoundsMock.posted).toHaveBeenCalledTimes(1);
        expect(ToastMock.present).toHaveBeenCalledWith({
          messageKey: 'bite-created-successfully',
          outcome: 'success',
        });
      },
    );

    it.each([
      ['submitNewBite', 'submitNewBite'],
      ['submitNewBiteAndAddAnother', 'submitNewBiteAndAddAnother'],
    ] as const)(
      'stays silent for a first Bite through %s, which celebrates instead',
      async (_, submit) => {
        Mock.hasOwnBites.mockResolvedValue(false);

        await service[submit](newBite);

        expect(SoundsMock.posted).not.toHaveBeenCalled();
      },
    );

    it('stays silent when the create fails', async () => {
      Mock.submitNewBite.mockRejectedValueOnce(new Error('offline'));

      await expect(service.submitNewBite(newBite)).rejects.toThrow('offline');

      expect(SoundsMock.posted).not.toHaveBeenCalled();
    });

    it('does not wait for the sound', async () => {
      SoundsMock.posted.mockReturnValueOnce(new Promise<void>(() => undefined));

      await service.submitNewBite(newBite);

      expect(ToastMock.present).toHaveBeenCalledTimes(1);
    });

    it('stays silent when a Bite is edited', async () => {
      await service.submitEditedBite({ id: '123', name: 'Edited' } as never);

      expect(SoundsMock.posted).not.toHaveBeenCalled();
    });
  });

  describe('submitEditedBite', () => {
    it('should submit edited bite', async () => {
      const editedBite = { id: '123', name: 'Edited Bite' };
      await service.submitEditedBite(editedBite);

      expect(Mock.submitEditedBite).toHaveBeenCalledWith(editedBite, undefined);
    });

    it('should navigate back to previous page', async () => {
      const editedBite = { id: '123', name: 'Edited Bite' };
      await service.submitEditedBite(editedBite);

      expect(Mock.back).toHaveBeenCalled();
    });

    it('clears the old city and country when the edit moves the Bite', async () => {
      Mock.biteValue.mockReturnValue({
        id: '123',
        position: { latitude: 49.0665, longitude: 18.9219 },
        city: 'Martin',
        countryCode: 'SK',
      });
      const editedBite = {
        id: '123',
        place: 'Karak Budapest Restaurant',
        position: { latitude: 47.4979, longitude: 19.0402 },
      };

      await service.submitEditedBite(editedBite);

      expect(Mock.submitEditedBite).toHaveBeenCalledWith(
        {
          ...editedBite,
          city: null,
          region: null,
          country: null,
          countryCode: null,
          formatted: null,
          addressStatus: 'pending',
        },
        undefined,
      );
    });

    it('leaves the address alone when the edit keeps the position', async () => {
      const position = { latitude: 49.0665, longitude: 18.9219 };
      Mock.biteValue.mockReturnValue({ id: '123', position, city: 'Martin' });
      const editedBite = {
        id: '123',
        name: 'Goulash',
        position: { ...position },
      };

      await service.submitEditedBite(editedBite);

      expect(Mock.submitEditedBite).toHaveBeenCalledWith(editedBite, undefined);
    });
  });

  /**
   * Issue #1610: the form checks the text before it saves. A refusal keeps
   * the user on the form with a toast; no answer saves anyway, because the
   * Bite has to save offline and the server judges it in any case.
   */
  describe('the content check', () => {
    it('keeps a refused new Bite on the form and says why', async () => {
      Mock.checkBiteContent.mockResolvedValue('refused');

      await service.submitNewBite({ id: '', name: 'Bad' });

      expect(Mock.submitNewBite).not.toHaveBeenCalled();
      expect(Mock.navigateBack).not.toHaveBeenCalled();
      expect(ToastMock.present).toHaveBeenCalledWith({
        messageKey: 'content-refused',
        outcome: 'failure',
      });
    });

    it('keeps a refused edit on the form and says why', async () => {
      Mock.checkBiteContent.mockResolvedValue('refused');

      await service.submitEditedBite({ id: '123', name: 'Bad' });

      expect(Mock.submitEditedBite).not.toHaveBeenCalled();
      expect(Mock.back).not.toHaveBeenCalled();
      expect(ToastMock.present).toHaveBeenCalledWith({
        messageKey: 'content-refused',
        outcome: 'failure',
      });
    });

    it('saves a Bite it could not check, as when offline', async () => {
      Mock.checkBiteContent.mockResolvedValue('unchecked');

      await service.submitNewBite({ id: '', name: 'Ramen' });
      await service.submitEditedBite({ id: '123', name: 'Ramen' });

      expect(Mock.submitNewBite).toHaveBeenCalled();
      expect(Mock.submitEditedBite).toHaveBeenCalled();
    });

    it('checks the text it is about to write', async () => {
      await service.submitNewBite({
        id: '',
        name: 'Ramen',
        tags: ['noodles'],
      } as never);

      expect(Mock.checkBiteContent).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Ramen', tags: ['noodles'] }),
      );
    });
  });

  describe('setEditingBite', () => {
    it('should set editing bite', () => {
      const bite = { id: '123', name: 'Editing Bite' };
      service.setEditingBite(bite);

      expect(Mock.setEditingBite).toHaveBeenCalledWith(bite);
    });
  });

  describe('clearCachedBite', () => {
    it('should clear the cached bite', () => {
      service.clearCachedBite();

      expect(Mock.clearCachedBite).toHaveBeenCalled();
    });
  });

  describe('determineCurrencyForPosition', () => {
    it('prefills the currency resolved for the position', async () => {
      Mock.getCurrencyByPosition.mockResolvedValue('KHR');

      await service.determineCurrencyForPosition({
        latitude: 11.55,
        longitude: 104.91,
      });

      expect(service.effectiveCurrency()).toBe('KHR');
    });

    it('falls back to the preferred currency when none is resolved', async () => {
      Mock.getCurrencyByPosition.mockResolvedValue(undefined);

      await service.determineCurrencyForPosition({
        latitude: 1,
        longitude: 2,
      });

      expect(service.effectiveCurrency()).toBe('EUR');
    });

    it('does not look up the same position twice', async () => {
      Mock.getCurrencyByPosition.mockResolvedValue('USD');

      await service.determineCurrencyForPosition({ latitude: 1, longitude: 2 });
      await service.determineCurrencyForPosition({ latitude: 1, longitude: 2 });

      expect(Mock.getCurrencyByPosition).toHaveBeenCalledTimes(1);
    });

    it('ignores an undefined position', async () => {
      await service.determineCurrencyForPosition(undefined);

      expect(Mock.getCurrencyByPosition).not.toHaveBeenCalled();
    });
  });

  /**
   * The links a prefilled draft carries, which the form cannot (issue #1114).
   *
   * `visitId`, `menuItemId` and `variantId` are not form controls - a guest can
   * neither see nor change them - so before this they were dropped between the
   * draft and Firestore, and the Bites written from a meal or a menu row
   * reached the collection with no link to either.
   */
  describe('the draft a Bite was started from', () => {
    const draft = {
      restaurantId: 'restaurant-1',
      visitId: 'visit-1',
      menuItemId: 'item-margherita',
      variantId: 'variant-large',
    };

    it('carries the meal and the dish onto the document', async () => {
      Mock.cachedBite.mockReturnValue(draft);

      await service.submitNewBite({
        id: '123',
        name: 'Margherita',
        restaurantId: 'restaurant-1',
      });

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        {
          name: 'Margherita',
          restaurantId: 'restaurant-1',
          visitId: 'visit-1',
          menuItemId: 'item-margherita',
          variantId: 'variant-large',
          // The guest chose the dish themself (issue #2216).
          menuItemLinkedBy: 'guest',
        },
        undefined,
      );
    });

    it('reports a Bite made from a meal as coming from one', async () => {
      Mock.cachedBite.mockReturnValue(draft);

      await service.submitNewBite({
        id: '123',
        name: 'Margherita',
        restaurantId: 'restaurant-1',
      });

      expect(AnalyticsMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.BiteCreated,
        { entry_point: 'visit' },
      );
    });

    /**
     * The guard that matters. Picking a different restaurant clears
     * `restaurantId` on the form, and a menu item id carried past that point
     * would file a Bite under a restaurant whose menu never had that dish.
     */
    it('drops the link once the Bite is about another restaurant', async () => {
      Mock.cachedBite.mockReturnValue(draft);

      await service.submitNewBite({
        id: '123',
        name: 'Margherita',
        restaurantId: 'restaurant-2',
      });

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        {
          name: 'Margherita',
          restaurantId: 'restaurant-2',
        },
        undefined,
      );
    });

    it('leaves a hand-written Bite alone', async () => {
      Mock.cachedBite.mockReturnValue(undefined);

      await service.submitNewBite({ id: '123', name: 'Test Bite' });

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        { name: 'Test Bite' },
        undefined,
      );
    });
  });

  /**
   * A copy of another member's Bite ticks the source off in the poster's
   * bucket lists once it is posted (issue #2018).
   */
  describe('a Bite copied from another one', () => {
    const copy = {
      name: 'Hibiscus ice tea',
      copiedFrom: { biteId: 'sams-bite', createdAt: '2026-11-13T19:00:00Z' },
    };

    it('ticks the source Bite off after the post', async () => {
      Mock.cachedBite.mockReturnValue(copy);
      // The real write drops the draft as its first act.
      Mock.submitNewBite.mockImplementationOnce(async () => {
        Mock.cachedBite.mockReturnValue(undefined);
      });

      await service.submitNewBite({ id: '', name: 'Hibiscus ice tea' });

      expect(Mock.markTriedOutInBucketlists).toHaveBeenCalledWith('sams-bite');
    });

    it('keeps the source id off the document', async () => {
      Mock.cachedBite.mockReturnValue(copy);

      await service.submitNewBite({ id: '', name: 'Hibiscus ice tea' });

      expect(Mock.submitNewBite).toHaveBeenCalledWith(
        { name: 'Hibiscus ice tea' },
        undefined,
      );
    });

    it('ticks nothing when the post fails', async () => {
      Mock.cachedBite.mockReturnValue(copy);
      Mock.submitNewBite.mockRejectedValueOnce(new Error('offline'));

      await expect(
        service.submitNewBite({ id: '', name: 'Hibiscus ice tea' }),
      ).rejects.toThrow('offline');

      expect(Mock.markTriedOutInBucketlists).not.toHaveBeenCalled();
    });

    it('ticks nothing for a Bite that is not a copy', async () => {
      Mock.cachedBite.mockReturnValue(undefined);

      await service.submitNewBite({ id: '', name: 'Test Bite' });

      expect(Mock.markTriedOutInBucketlists).not.toHaveBeenCalled();
    });
  });

  describe('descriptionGenerator (issue #2030)', () => {
    const inputs = { dishName: 'Mantı', language: 'de' };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('returns the description and counts a success', async () => {
      Mock.generateDescription.mockResolvedValue({
        status: 'ok',
        description: 'Kleine Teigtaschen mit Joghurt.',
      });

      await expect(
        service.descriptionGenerator(inputs, 'create'),
      ).resolves.toBe('Kleine Teigtaschen mit Joghurt.');
      expect(Mock.generateDescription).toHaveBeenCalledWith(inputs);
      expect(AnalyticsMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.BiteDescriptionGenerated,
        { result: 'success', mode: 'create' },
      );
      expect(ToastMock.present).not.toHaveBeenCalled();
    });

    it('tells the user the day’s limit is used up', async () => {
      Mock.generateDescription.mockResolvedValue({ status: 'limit' });

      await expect(
        service.descriptionGenerator(inputs, 'edit'),
      ).resolves.toBeUndefined();
      expect(ToastMock.present).toHaveBeenCalledWith({
        messageKey: 'description-limit-reached',
        outcome: 'failure',
      });
      expect(AnalyticsMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.BiteDescriptionGenerated,
        { result: 'limit_reached', mode: 'edit' },
      );
    });

    it('tells the user no description could be written', async () => {
      Mock.generateDescription.mockResolvedValue({ status: 'unavailable' });

      await service.descriptionGenerator(inputs, 'create');

      expect(ToastMock.present).toHaveBeenCalledWith({
        messageKey: 'description-unavailable',
        outcome: 'failure',
      });
      expect(AnalyticsMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.BiteDescriptionGenerated,
        { result: 'error', mode: 'create' },
      );
    });
  });
});
