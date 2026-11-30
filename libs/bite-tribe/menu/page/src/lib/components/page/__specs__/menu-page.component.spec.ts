import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef, Pipe, PipeTransform } from '@angular/core';
import { By } from '@angular/platform-browser';
import {
  AlertController,
  provideIonicAngular,
} from '@ionic/angular/standalone';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addNecessaryIcons } from 'utils';
import { of, throwError } from 'rxjs';
import type { Bite, Menu, MenuItem, Restaurant } from 'model';
import { MenuPage } from '../menu-page.component';
import { MenuComponent } from '../../menu/menu.component';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

addNecessaryIcons();

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  getActiveLang: jest.fn((): string => 'en'),
  load: jest.fn(() => of({})),
  config: {
    reRenderOnLangChange: jest.fn(),
  },
  langChanges$: of(),
};

const RESTAURANT = {
  name: 'China Wok',
  image: 'restaurant.jpg',
} as Restaurant;

const MENU = { id: 'menu-1', categories: [] } as unknown as Menu;

/**
 * Lets the page's failure report run to completion. Reporting waits for the
 * active language before it writes the alert, so a single microtask tick is not
 * enough to reach the presented overlay.
 */
const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Ionic mounts alerts on the app root, so the page only ever holds a handle to
 * one. The handle is what the page presents and, on teardown, dismisses.
 */
const alertStub = (): { present: jest.Mock; dismiss: jest.Mock } => ({
  present: jest.fn(),
  dismiss: jest.fn().mockResolvedValue(true),
});

describe(MenuPage.name, () => {
  let fixture: ComponentFixture<MenuPage>;
  let component: MenuPage;
  let componentRef: ComponentRef<MenuPage>;
  let alertController: AlertController;

  const query = (selector: string): Element | null =>
    fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    })
      .overrideComponent(MenuComponent, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .overrideComponent(MenuPage, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(MenuPage);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    alertController = TestBed.inject(AlertController);
    componentRef.setInput('restaurant', RESTAURANT);
    fixture.detectChanges();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('given a menu that is still loading', () => {
    beforeEach(() => {
      componentRef.setInput('isMenuLoading', true);
      fixture.detectChanges();
    });

    it('should show the skeleton state', () => {
      expect(query('[data-testid="menu-loading-skeleton"]')).toBeTruthy();
    });

    it('should not show the empty state, which would claim there is no menu', () => {
      expect(query('bt-menu')).toBeNull();
    });
  });

  describe('given a menu that could not be resolved', () => {
    it('should block the page with a dismissal-proof alert offering the way back and the read again', async () => {
      const alert = alertStub();
      let created: Parameters<AlertController['create']>[0] | undefined;
      jest
        .spyOn(alertController, 'create')
        .mockImplementation(async (options) => {
          created = options;
          return alert as never;
        });
      jest.spyOn(component.goBack, 'emit');
      jest.spyOn(component.retryLoad, 'emit');

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      expect(alert.present).toHaveBeenCalled();
      expect(created?.backdropDismiss).toBe(false);

      const buttons = created?.buttons as {
        handler?: () => void;
      }[];
      expect(buttons).toHaveLength(2);

      buttons[0].handler?.();
      expect(component.goBack.emit).toHaveBeenCalled();

      buttons[1].handler?.();
      expect(component.retryLoad.emit).toHaveBeenCalled();
    });

    it('should not show the empty state underneath, which would claim there is no menu', async () => {
      jest
        .spyOn(alertController, 'create')
        .mockImplementation(async () => alertStub() as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      expect(query('bt-menu')).toBeNull();
      expect(query('[data-testid="menu-loading-skeleton"]')).toBeTruthy();
    });

    it('should report the failure once, not on every check', async () => {
      const create = jest
        .spyOn(alertController, 'create')
        .mockImplementation(async () => alertStub() as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      expect(create).toHaveBeenCalledTimes(1);
    });

    it('should report the failure again once the retry fails again', async () => {
      const create = jest
        .spyOn(alertController, 'create')
        .mockImplementation(async () => alertStub() as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      // The retry puts the read back in flight before it fails again.
      componentRef.setInput('isMenuUnavailable', false);
      componentRef.changeDetectorRef.detectChanges();
      await settle();
      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      expect(create).toHaveBeenCalledTimes(2);
    });

    it('should still reach the screen when the failure returns mid-report', async () => {
      // A cold start onto a menu route asks for the read twice, so the page can
      // give up, recover and give up again while one report is still running.
      // The second failure used to find the single-flight guard closed and the
      // page then said nothing at all. See GitHub issue #1382.
      let finishDismiss!: () => void;
      const abandoned = {
        present: jest.fn(),
        dismiss: jest.fn(
          () =>
            new Promise<boolean>((resolve) => {
              finishDismiss = (): void => resolve(true);
            }),
        ),
      };
      const presented = alertStub();
      jest
        .spyOn(alertController, 'create')
        .mockImplementationOnce(async () => abandoned as never)
        .mockImplementation(async () => presented as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();

      // The read is in flight again before the first report has an alert to
      // show, so that report is abandoned while it takes its alert down.
      componentRef.setInput('isMenuUnavailable', false);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      expect(abandoned.dismiss).toHaveBeenCalled();

      // It fails again while that teardown is still running.
      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      finishDismiss();
      await settle();

      expect(presented.present).toHaveBeenCalled();
    });

    it('should say nothing more once the read has recovered mid-report', async () => {
      // The dropped failure is only worth answering while the page is still on
      // it. A read that came back in the meantime has nothing left to report.
      let finishDismiss!: () => void;
      const abandoned = {
        present: jest.fn(),
        dismiss: jest.fn(
          () =>
            new Promise<boolean>((resolve) => {
              finishDismiss = (): void => resolve(true);
            }),
        ),
      };
      const second = alertStub();
      jest
        .spyOn(alertController, 'create')
        .mockImplementationOnce(async () => abandoned as never)
        .mockImplementation(async () => second as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();

      componentRef.setInput('isMenuUnavailable', false);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      // The menu arrives after all, before the abandoned report finishes.
      componentRef.setInput('isMenuUnavailable', false);
      componentRef.changeDetectorRef.detectChanges();

      finishDismiss();
      await settle();

      expect(second.present).not.toHaveBeenCalled();
    });

    it('should take its alert down with the page', async () => {
      const alert = alertStub();
      jest
        .spyOn(alertController, 'create')
        .mockImplementation(async () => alert as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      // Ionic mounts the alert on the app root, so an alert left behind sits
      // over whatever the user navigated back to - and its backdrop refuses
      // dismissal, swallowing every tap underneath. See issue #1304.
      fixture.destroy();
      await settle();

      expect(alert.dismiss).toHaveBeenCalled();
    });
  });

  describe('given a language that is still loading', () => {
    it('should still report the failure when the language cannot be loaded', async () => {
      // Transloco falls back on its own, and a page that has given up has to
      // say so either way. See GitHub issue #1382.
      MockTranslocoService.load.mockReturnValueOnce(
        throwError(() => new Error('offline')),
      );
      const alert = alertStub();
      jest
        .spyOn(alertController, 'create')
        .mockImplementation(async () => alert as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();
      await settle();

      expect(alert.present).toHaveBeenCalled();
    });

    it('should fall back to English when no language is active yet', () => {
      MockTranslocoService.getActiveLang.mockReturnValueOnce(
        undefined as unknown as string,
      );
      jest
        .spyOn(alertController, 'create')
        .mockImplementation(async () => alertStub() as never);

      componentRef.setInput('isMenuUnavailable', true);
      componentRef.changeDetectorRef.detectChanges();

      expect(MockTranslocoService.load).toHaveBeenCalledWith('en');
    });
  });

  describe('given a loaded menu with no items', () => {
    beforeEach(() => {
      componentRef.setInput('menu', MENU);
      fixture.detectChanges();
    });

    it('should keep the empty state it has always had', () => {
      expect(query('bt-menu')).toBeTruthy();
      expect(query('[data-testid="menu-loading-skeleton"]')).toBeNull();
    });

    it('should show the restaurant photo', () => {
      expect(query('ion-img')).toBeTruthy();
    });
  });

  describe('given the place it is a menu for', () => {
    it('should name the Restaurant it belongs to', () => {
      expect(fixture.componentInstance.placeName()).toBe('China Wok');
    });

    it('should fall back to the place the Bite records', () => {
      // A menu reached from a Bite of an unverified Restaurant has no
      // Restaurant document to take a name from.
      componentRef.setInput('restaurant', undefined);
      componentRef.setInput('bite', { place: 'Curry Corner' } as Bite);
      fixture.detectChanges();

      expect(fixture.componentInstance.placeName()).toBe('Curry Corner');
    });

    it('should name nothing when neither the Restaurant nor a Bite is known', () => {
      // Reached directly, the menu route has neither in the store yet, so the
      // heading is left out rather than rendered blank.
      componentRef.setInput('restaurant', undefined);
      componentRef.setInput('bite', undefined);
      fixture.detectChanges();

      expect(fixture.componentInstance.placeName()).toBeUndefined();
    });

    it('should prefer the stored photo path over the inline image', () => {
      // A saved Restaurant carries a storage path; only a Bite-derived one
      // still carries the image inline.
      componentRef.setInput('restaurant', {
        name: 'China Wok',
        image: 'inline.jpg',
        imagePath: 'restaurants/china-wok.jpg',
      } as Restaurant);
      fixture.detectChanges();

      expect(fixture.componentInstance.imageSrc()).toBe(
        'restaurants/china-wok.jpg',
      );
    });
  });

  describe('given a restaurant with no photo', () => {
    it('should render no image header at all rather than an empty one', () => {
      // The header used to reserve 300px for an `ion-img` with no source, which
      // read as a broken page. See GitHub issue #1382.
      componentRef.setInput('restaurant', { name: 'China Wok' } as Restaurant);
      componentRef.setInput('menu', MENU);
      fixture.detectChanges();

      expect(query('ion-img')).toBeNull();
    });
  });

  /**
   * A menu verification put together from guests' Bites says so above the
   * categories, because its prices are guest averages (GitHub issue #1511).
   */
  describe('given a menu derived from Bites', () => {
    const DERIVED = {
      id: 'menu-1',
      derivedFromBites: true,
      categories: [
        {
          id: 'category-bites',
          title: 'Dishes',
          items: [{ id: 'item-1', name: 'Margherita', price: 12 }],
        },
      ],
    } as unknown as Menu;

    const notice = (): Element | null =>
      query('[data-testid="derived-menu-notice"]');

    it('should show the notice when the menu has an item', () => {
      componentRef.setInput('menu', DERIVED);
      fixture.detectChanges();

      expect(notice()?.textContent).toContain('menu-derived-from-bites-notice');
    });

    it('should show no notice when the derived menu has no items', () => {
      componentRef.setInput('menu', {
        ...DERIVED,
        categories: [{ id: 'category-bites', title: 'Dishes', items: [] }],
      } as unknown as Menu);
      fixture.detectChanges();

      expect(notice()).toBeNull();
    });

    it('should show no notice on a menu that does not carry the flag', () => {
      componentRef.setInput('menu', {
        ...DERIVED,
        derivedFromBites: undefined,
      } as Menu);
      fixture.detectChanges();

      expect(notice()).toBeNull();
    });
  });

  // GitHub issue #2200.
  describe('given a dietary filter', () => {
    const dish = (id: string): MenuItem => ({
      id,
      name: id,
      description: '',
      price: 9,
    });
    const menuOf = (...ids: string[]): Menu =>
      ({
        id: 'menu-1',
        categories: [{ id: 'c1', title: 'Mains', items: ids.map(dish) }],
      }) as Menu;
    const menuIds = (): string[][] =>
      fixture.debugElement
        .queryAll(By.directive(MenuComponent))
        .map((node) =>
          (node.componentInstance as MenuComponent)
            .visibleCategories()
            .flatMap((category) => category.items.map((item) => item.id)),
        );

    beforeEach(() => {
      componentRef.setInput('menu', menuOf('salad', 'pasta', 'steak'));
    });

    it('shows the whole menu and no chip without dietary choices', () => {
      fixture.detectChanges();

      expect(query('[data-testid="menu-dietary-filter"]')).toBeNull();
      expect(menuIds()).toEqual([['salad', 'pasta', 'steak']]);
    });

    it('shows what fits as served, and apart from it what can be made to fit', () => {
      componentRef.setInput('dietaryLabels', ['vegan']);
      componentRef.setInput('dietarySplit', {
        served: menuOf('salad'),
        onRequest: menuOf('pasta'),
      });
      fixture.detectChanges();

      expect(query('[data-testid="menu-dietary-filter"]')).not.toBeNull();
      expect(query('[data-testid="menu-dietary-on-request"]')).not.toBeNull();
      expect(menuIds()).toEqual([['salad'], ['pasta']]);
    });

    it('says so when no dish fits as served', () => {
      componentRef.setInput('dietaryLabels', ['vegan']);
      componentRef.setInput('dietarySplit', {
        served: menuOf(),
        onRequest: menuOf(),
      });
      fixture.detectChanges();

      expect(query('[data-testid="menu-dietary-empty"]')).not.toBeNull();
      expect(query('[data-testid="menu-dietary-on-request"]')).toBeNull();
      expect(menuIds()).toEqual([]);
    });

    it('keeps the chip but the whole menu once the filter is off', () => {
      componentRef.setInput('dietaryLabels', ['vegan']);
      componentRef.setInput('dietarySettings', {
        enabled: false,
        source: 'reported',
      });
      fixture.detectChanges();

      expect(query('[data-testid="menu-dietary-filter"]')).not.toBeNull();
      expect(menuIds()).toEqual([['salad', 'pasta', 'steak']]);
    });
  });
});
