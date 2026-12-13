import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoService } from '@jsverse/transloco';
import { Restaurant, restaurantSetupChecklist } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons } from 'utils';
import {
  OverviewMenuRow,
  overviewMenuRow,
  OverviewRow,
  overviewRow,
  RestaurantOverviewComponent,
} from '../restaurant-overview.component';

addNecessaryIcons();

const BARE = {
  id: 'r-1',
  name: 'Trattoria Roma',
  position: { latitude: 0, longitude: 0 },
} as Restaurant;

const COMPLETE: Restaurant = {
  ...BARE,
  imagePath: 'https://example.test/photo.jpg',
  categories: ['restaurant', 'pub'],
  description: '  Wood-fired since 1974.  ',
  socialMediaLinks: [
    { network: 'instagram', url: 'https://instagram.com/x' },
    { network: 'website', url: '' },
  ],
  address: {
    street: 'Via Roma 1',
    postcode: '80100',
    city: 'Napoli',
    country: 'Italy',
  },
  position: { latitude: 40.85, longitude: 14.27 },
  openingHours: [
    { day: 'monday', isOpen: false, timeRanges: [] },
    {
      day: 'tuesday',
      isOpen: true,
      timeRanges: [{ from: '11:00', to: '22:00' }],
    },
    {
      day: 'wednesday',
      isOpen: true,
      timeRanges: [{ from: '22:00', to: '02:00' }],
    },
    // Marked open without times: guests see it closed, so it is not counted (#2227).
    { day: 'thursday', isOpen: true, timeRanges: [] },
  ] as unknown as Restaurant['openingHours'],
  facilities: { genderNeutralRestroom: false },
  tableOrdering: { enabled: true, timeZone: 'Europe/Rome' },
  menuId: 'menu-1',
  menuReviewedAtTimestamp: 1,
};

const rowOf = (
  restaurant: Restaurant,
  section: Parameters<typeof overviewRow>[1],
): OverviewRow =>
  overviewRow(restaurant, section, restaurantSetupChecklist(restaurant));

/** See GitHub issue #2183. */
describe('overviewRow', () => {
  it.each([
    ['photo', { valueKey: 'restaurant-overview-photo' }],
    [
      'categories',
      {
        valueKeys: [
          'restaurant-category-restaurant',
          'restaurant-category-pub',
        ],
      },
    ],
    ['about', { value: 'Wood-fired since 1974.' }],
    ['links', { value: 'Instagram' }],
    ['address', { value: 'Via Roma 1, 80100 Napoli' }],
    ['position', { valueKey: 'restaurant-overview-position' }],
    [
      'opening-hours',
      { valueKey: 'restaurant-overview-open-days', valueParams: { count: 2 } },
    ],
    ['facilities', { valueKey: 'restaurant-overview-restroom-no' }],
    ['table-ordering', { valueKey: 'restaurant-overview-ordering-on' }],
  ] as const)('summarises %s from what is stored', (section, expected) => {
    expect(rowOf(COMPLETE, section)).toEqual({
      section,
      counted: section !== 'position' && section !== 'table-ordering',
      missing: false,
      ...expected,
    });
  });

  it.each([
    'photo',
    'categories',
    'about',
    'links',
    'address',
    'opening-hours',
    'facilities',
  ] as const)('marks %s missing on a bare restaurant', (section) => {
    expect(rowOf(BARE, section)).toEqual({
      section,
      counted: true,
      missing: true,
    });
  });

  it('shows no position for the null island a new restaurant starts on', () => {
    expect(rowOf(BARE, 'position')).toEqual({
      section: 'position',
      counted: false,
      missing: false,
    });
  });

  /** See GitHub issue #2341. */
  it('says a mobile vendor is one beside its categories', () => {
    expect(
      rowOf({ ...BARE, categories: ['food-truck'], mobile: true }, 'categories')
        .valueKeys,
    ).toEqual(['restaurant-category-food-truck', 'restaurant-mobile']);
    expect(rowOf({ ...BARE, mobile: true }, 'categories').valueKeys).toEqual([
      'restaurant-mobile',
    ]);
  });

  /** See GitHub issue #2342. */
  describe('current location', () => {
    const setAt = new Date(2026, 11, 3, 9).getTime();
    const vendor = {
      ...BARE,
      mobile: true,
      currentPosition: {
        latitude: 47.37,
        longitude: 8.54,
        mode: 'manual',
        setAtTimestamp: setAt,
        staleAtTimestamp: new Date(2026, 11, 4).getTime(),
      },
    } as Restaurant;
    const at = (now: Date): OverviewRow =>
      overviewRow(
        vendor,
        'current-location',
        restaurantSetupChecklist(vendor),
        now.getTime(),
      );

    it('says until when guests see it, uncounted', () => {
      expect(at(new Date(2026, 11, 3, 23, 59))).toEqual({
        section: 'current-location',
        counted: false,
        missing: false,
        valueKey: 'restaurant-overview-current-location-live',
      });
    });

    it('reads it as unknown from local midnight', () => {
      expect(at(new Date(2026, 11, 4)).valueKey).toBe(
        'restaurant-overview-current-location-unknown',
      );
    });
  });

  it('says table ordering is off when it was never set', () => {
    expect(rowOf(BARE, 'table-ordering').valueKey).toBe(
      'restaurant-overview-ordering-off',
    );
  });

  /** See GitHub issue #2194. */
  it('lists the stated dietary statements, and nothing before any', () => {
    expect(
      rowOf(
        { ...BARE, dietaryStatements: ['fully-halal', 'fully-plant-based'] },
        'dietary',
      ),
    ).toEqual({
      section: 'dietary',
      // Optional, so it has no checklist item and counts toward nothing (#2221).
      counted: false,
      missing: false,
      valueKeys: [
        'dietary-statement-fully-plant-based',
        'dietary-statement-fully-halal',
      ],
    });
    expect(rowOf(BARE, 'dietary')).toEqual({
      section: 'dietary',
      counted: false,
      missing: false,
    });
  });

  it('says a stated restroom yes', () => {
    expect(
      rowOf(
        { ...BARE, facilities: { genderNeutralRestroom: true } },
        'facilities',
      ).valueKey,
    ).toBe('restaurant-overview-restroom-yes');
  });

  it('writes an address without a street as the place alone', () => {
    expect(
      rowOf(
        { ...BARE, address: { city: 'Napoli' } as Restaurant['address'] },
        'address',
      ).value,
    ).toBe('Napoli');
  });

  it('shows nothing for the menu code, which is an action rather than a row', () => {
    expect(rowOf(COMPLETE, 'menu-code')).toEqual({
      section: 'menu-code',
      counted: false,
      missing: false,
    });
  });

  it.each(['position', 'table-ordering'] as const)(
    'does not count %s, which the setup progress leaves out (#2221)',
    (section) => {
      expect(rowOf(BARE, section).counted).toBe(false);
    },
  );
});

/** See GitHub issue #2221. */
describe('overviewMenuRow', () => {
  const menuRowOf = (restaurant: Restaurant): OverviewMenuRow =>
    overviewMenuRow(restaurant, restaurantSetupChecklist(restaurant));

  it('says there is no menu yet, and counts it missing', () => {
    expect(menuRowOf(BARE)).toEqual({
      valueKey: 'restaurant-overview-menu-none',
      missing: true,
    });
  });

  it('says a menu nobody has saved is not checked yet', () => {
    expect(menuRowOf({ ...BARE, menuId: 'menu-1' })).toEqual({
      valueKey: 'restaurant-overview-menu-unchecked',
      missing: true,
    });
  });

  it('says a saved menu is checked', () => {
    expect(menuRowOf(COMPLETE)).toEqual({
      valueKey: 'restaurant-overview-menu-checked',
      missing: false,
    });
  });
});

describe(RestaurantOverviewComponent.name, () => {
  let fixture: ComponentFixture<RestaurantOverviewComponent>;
  let component: RestaurantOverviewComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        {
          provide: TranslocoService,
          useValue: {
            translate: jest.fn((key: string): string => key),
            config: { reRenderOnLangChange: jest.fn() },
            langChanges$: of(),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(RestaurantOverviewComponent);
    component = fixture.componentInstance;
  });

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const show = (restaurant: Restaurant | undefined): void => {
    fixture.componentRef.setInput('restaurant', restaurant);
    fixture.detectChanges();
  };

  it('lists one row per section that is filled in', () => {
    show(COMPLETE);

    expect(
      [...el().querySelectorAll('ion-item')].map((item) =>
        item.getAttribute('data-testid'),
      ),
    ).toEqual([
      'restaurant-section-photo',
      'restaurant-section-categories',
      'restaurant-section-about',
      'restaurant-section-links',
      'restaurant-section-address',
      'restaurant-section-position',
      'restaurant-section-opening-hours',
      'restaurant-section-facilities',
      'restaurant-section-dietary',
      'restaurant-section-table-ordering',
      'restaurant-section-menu',
    ]);
  });

  /**
   * The restaurant #2221 was found on: only a position, and ordering at the
   * table off. The progress said "0 of 8 done" over two ticks.
   */
  it.each([
    ['a bare restaurant', BARE],
    [
      'a half set-up one',
      {
        ...BARE,
        imagePath: 'https://example.test/photo.jpg',
        description: 'Wood-fired.',
        menuId: 'menu-1',
      } as Restaurant,
    ],
    ['a set-up one', COMPLETE],
  ])(
    'ticks as many rows as the progress counts done, on %s',
    (_, restaurant) => {
      show(restaurant);
      const items = restaurantSetupChecklist(restaurant);
      const status = (value: string): number =>
        el().querySelectorAll(`ion-item ion-icon[data-status="${value}"]`)
          .length;

      expect(status('done')).toBe(items.filter((item) => item.done).length);
      expect(status('done') + status('missing')).toBe(items.length);
    },
  );

  /** Only a mobile vendor has a position right now (GitHub issue #2342). */
  it('lists the current location for a mobile vendor, after its position', () => {
    fixture.componentRef.setInput('now', Date.UTC(2026, 11, 3, 12));
    show({ ...COMPLETE, mobile: true });

    const rows = [...el().querySelectorAll('ion-item')].map((item) =>
      item.getAttribute('data-testid'),
    );

    expect(rows.indexOf('restaurant-section-current-location')).toBe(
      rows.indexOf('restaurant-section-position') + 1,
    );
  });

  it('shows no status on the rows the progress does not count', () => {
    show(BARE);

    for (const section of ['position', 'table-ordering']) {
      const icon = el().querySelector(
        `[data-testid="restaurant-section-${section}"] ion-icon`,
      );

      expect(icon?.classList).toContain('no-status');
      expect(icon?.getAttribute('data-status')).toBeNull();
    }
  });

  it('opens the menu from its row, or creates one when there is none', () => {
    const edited = jest.fn();
    const created = jest.fn();
    component.editMenu.subscribe(edited);
    component.createMenu.subscribe(created);
    const menuRow = (): HTMLElement | null =>
      el().querySelector<HTMLElement>(
        'ion-item[data-testid="restaurant-section-menu"]',
      );

    show(COMPLETE);
    menuRow()?.click();
    expect(edited).toHaveBeenCalledWith(COMPLETE);

    show(BARE);
    menuRow()?.click();
    expect(created).toHaveBeenCalled();
  });

  it('lists nothing before the restaurant has loaded', () => {
    show(undefined);

    expect(el().querySelectorAll('ion-item')).toHaveLength(0);
  });

  it('shows the setup progress while something is missing, and not after', () => {
    show(BARE);
    expect(
      el().querySelector('[data-testid="restaurant-setup-progress"]'),
    ).toBeTruthy();

    show(COMPLETE);
    expect(
      el().querySelector('[data-testid="restaurant-setup-progress"]'),
    ).toBeNull();
  });

  /** See GitHub issue #2302. */
  it('names the menu the restaurant has as the next step', () => {
    const onlyMenuMissing = {
      ...COMPLETE,
      menuId: 'm-1',
      menuReviewedAtTimestamp: undefined,
    } as Restaurant;
    const nextKey = (): string | undefined => component['progress']()?.nextKey;

    show(onlyMenuMissing);
    expect(nextKey()).toBe('setup-checklist-menu-review');

    fixture.componentRef.setInput('menuBuiltFromBites', true);
    fixture.detectChanges();
    expect(nextKey()).toBe('setup-checklist-menu-reviewed');

    show({ ...onlyMenuMissing, menuId: undefined } as Restaurant);
    expect(nextKey()).toBe('setup-checklist-menu-create');
  });

  /** See GitHub issue #2307. */
  it('shows ordering at the table as "Coming soon", and does not open it', () => {
    const opened: string[] = [];
    component.openSection.subscribe((section) => opened.push(section));
    fixture.componentRef.setInput('tableOrderingAvailable', false);
    show(COMPLETE);
    const row = el().querySelector(
      '[data-testid="restaurant-section-table-ordering"]',
    ) as HTMLElement;

    expect(row.getAttribute('aria-disabled')).toBe('true');
    row.click();

    expect(opened).toEqual([]);
    expect(
      component['rows']().find((r) => r.section === 'table-ordering')?.valueKey,
    ).toBe('table-ordering-coming-soon');
  });

  it('opens the section of the row that was tapped', () => {
    show(COMPLETE);
    const opened = jest.fn();
    component.openSection.subscribe(opened);

    el()
      .querySelector<HTMLElement>('[data-testid="restaurant-section-about"]')
      ?.click();

    expect(opened).toHaveBeenCalledWith('about');
  });

  it('opens the menu code from its action', () => {
    show(COMPLETE);
    const opened = jest.fn();
    component.openSection.subscribe(opened);

    el()
      .querySelector<HTMLElement>(
        'ion-button[data-testid="restaurant-section-menu-code"]',
      )
      ?.click();

    expect(opened).toHaveBeenCalledWith('menu-code');
  });

  it('edits the menu a restaurant has, and creates one it does not', () => {
    const edited = jest.fn();
    const created = jest.fn();
    component.editMenu.subscribe(edited);
    component.createMenu.subscribe(created);

    show(COMPLETE);
    el()
      .querySelector<HTMLElement>('[data-testid="restaurant-edit-menu"]')
      ?.click();
    expect(edited).toHaveBeenCalledWith(COMPLETE);

    show(BARE);
    el()
      .querySelector<HTMLElement>('[data-testid="restaurant-create-menu"]')
      ?.click();
    expect(created).toHaveBeenCalled();
  });

  /** GitHub issues #2216 and #2479. */
  describe('the way to Guest Bites', () => {
    const guestBites = (): HTMLElement | null =>
      el().querySelector('[data-testid="restaurant-guest-bites"]');

    it.each([
      ['a restaurant with a menu', { ...BARE, menuId: 'menu-1' }, true],
      ['a mobile vendor without a menu', { ...BARE, mobile: true }, true],
      ['a fixed restaurant without a menu', BARE, false],
    ] as const)('is shown for %s: %s', (_, restaurant, shown) => {
      show(restaurant as Restaurant);

      expect(!!guestBites()).toBe(shown);
    });

    it('says how many Bites wait on a mobile vendor without a menu', () => {
      const opened = jest.fn();
      component.openGuestBites.subscribe(opened);
      fixture.componentRef.setInput('guestBitesToLink', 2);
      show({ ...BARE, mobile: true } as Restaurant);

      expect(
        el().querySelector('[data-testid="restaurant-guest-bites-count"]'),
      ).not.toBeNull();
      expect(
        el().querySelector('[data-testid="restaurant-create-menu"]'),
      ).not.toBeNull();

      guestBites()?.click();
      expect(opened).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'r-1' }),
      );
    });
  });

  it.each([
    ['edit-restaurant-staff', 'manageStaff'],
    ['edit-restaurant-floor-plan', 'editFloorPlan'],
    ['edit-restaurant-table-plan', 'openTablePlan'],
  ] as const)('%s emits %s', (testId, outputName) => {
    show(COMPLETE);
    const emitted = jest.fn();
    component[outputName].subscribe(emitted);

    el().querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click();

    expect(emitted).toHaveBeenCalled();
  });
});
