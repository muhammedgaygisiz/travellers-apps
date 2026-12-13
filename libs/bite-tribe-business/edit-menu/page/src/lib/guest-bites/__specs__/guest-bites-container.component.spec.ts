import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { Restaurant } from 'model';
import { getIonicConfig } from 'utils';
import { GuestBitesContainer } from '../guest-bites-container.component';
import { GuestBitesService } from '../guest-bites.service';

jest.mock('bite-tribe/menu-data-access');
jest.mock('@capacitor-firebase/firestore');
jest.mock('@capacitor-firebase/analytics');

/**
 * The vendor's unlinked Bites are read once the restaurant is known to be
 * mobile (GitHub issue #2346).
 */
describe(GuestBitesContainer.name, () => {
  let service: {
    restaurant: ReturnType<typeof signal<Restaurant | undefined>>;
    menu: ReturnType<typeof signal>;
    bites: ReturnType<typeof signal>;
    vendorBites: ReturnType<typeof signal>;
    load: jest.Mock;
    loadVendorBites: jest.Mock;
  };

  beforeEach(() => {
    service = {
      restaurant: signal<Restaurant | undefined>(undefined),
      menu: signal(undefined),
      bites: signal([]),
      vendorBites: signal(undefined),
      load: jest.fn().mockResolvedValue(undefined),
      loadVendorBites: jest.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideIonicAngular(getIonicConfig()),
        { provide: GuestBitesService, useValue: service },
      ],
    });
  });

  const render = async (): Promise<void> => {
    const fixture = TestBed.createComponent(GuestBitesContainer);
    fixture.detectChanges();
    await fixture.whenStable();
  };

  it('loads the Bites when it opens', async () => {
    await render();

    expect(service.load).toHaveBeenCalled();
  });

  it('reads the vendor Bites once the restaurant turns out to be mobile', async () => {
    await render();

    expect(service.loadVendorBites).not.toHaveBeenCalled();

    service.restaurant.set({ id: 'vendor-1', mobile: true } as Restaurant);
    TestBed.tick();

    expect(service.loadVendorBites).toHaveBeenCalledWith('vendor-1');
  });

  it('reads no vendor Bites for a fixed restaurant', async () => {
    service.restaurant.set({ id: 'restaurant-1' } as Restaurant);

    await render();

    expect(service.loadVendorBites).not.toHaveBeenCalled();
  });
});
