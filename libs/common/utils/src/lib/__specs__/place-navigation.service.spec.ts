import { TestBed } from '@angular/core/testing';
import { AppLauncher } from '@capacitor/app-launcher';
import { AlertController, Platform } from '@ionic/angular';
import type { Mock, MockInstance } from 'vitest';
import { PlaceNavigationService } from '../place-navigation.service';

vi.mock('@capacitor/app-launcher', () => ({
  AppLauncher: { canOpenUrl: vi.fn() },
}));

describe(PlaceNavigationService.name, () => {
  const place = {
    name: 'Jay Fai',
    position: { latitude: 13.75, longitude: 100.5 },
  };
  let service: PlaceNavigationService;
  let platform: { is: Mock };
  let alert: { present: Mock };
  let alertController: { create: Mock };
  let open: MockInstance;

  beforeEach(() => {
    platform = { is: vi.fn(() => false) };
    alert = { present: vi.fn() };
    alertController = { create: vi.fn().mockResolvedValue(alert) };
    TestBed.configureTestingModule({
      providers: [
        { provide: Platform, useValue: platform },
        { provide: AlertController, useValue: alertController },
      ],
    });
    service = TestBed.inject(PlaceNavigationService);
    open = vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    open.mockRestore();
    vi.clearAllMocks();
  });

  it('does nothing for a place without a position', async () => {
    await service.open({ name: 'Nowhere' });

    expect(open).not.toHaveBeenCalled();
  });

  it('opens Google Maps directions in a new tab on the web', async () => {
    await service.open(place);

    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/dir/?api=1&destination=13.75,100.5',
      '_blank',
    );
  });

  it('routes Google Maps to a Google place by its id (issue #2503)', async () => {
    await service.open({ ...place, placeId: 'ChIJ-jay-fai' });

    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/dir/?api=1&destination=13.75,100.5&destination_place_id=ChIJ-jay-fai',
      '_blank',
    );
  });

  it("ignores a known restaurant's place id, which is not Google's", async () => {
    await service.open({ ...place, placeId: 'restaurant:r-1' });

    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/dir/?api=1&destination=13.75,100.5',
      '_blank',
    );
  });

  it('hands Android a geo URL named after the place', async () => {
    platform.is.mockImplementation((name: string) => name === 'android');

    await service.open(place);

    expect(open).toHaveBeenCalledWith(
      'geo:0,0?q=13.75,100.5(Jay%20Fai)',
      '_system',
    );
  });

  describe('on iOS', () => {
    beforeEach(() => {
      platform.is.mockImplementation((name: string) => name === 'ios');
    });

    it('opens Apple Maps without Google Maps installed', async () => {
      (AppLauncher.canOpenUrl as Mock).mockResolvedValue({ value: false });

      await service.open(place);

      expect(open).toHaveBeenCalledWith('maps://?daddr=13.75,100.5', '_system');
    });

    it('opens Apple Maps when the check fails', async () => {
      (AppLauncher.canOpenUrl as Mock).mockRejectedValue(new Error('no'));

      await service.open(place);

      expect(open).toHaveBeenCalledWith('maps://?daddr=13.75,100.5', '_system');
    });

    it('lets the user choose when Google Maps is installed', async () => {
      (AppLauncher.canOpenUrl as Mock).mockResolvedValue({ value: true });

      await service.open(place);
      const { buttons } = alertController.create.mock.calls[0][0] as {
        buttons: { text: string; handler?: () => void }[];
      };
      buttons.find(({ text }) => text === 'Apple Maps')?.handler?.();
      buttons.find(({ text }) => text === 'Google Maps')?.handler?.();

      expect(alert.present).toHaveBeenCalled();
      expect(open).toHaveBeenCalledWith('maps://?daddr=13.75,100.5', '_system');
      expect(open).toHaveBeenCalledWith(
        'comgooglemaps://?daddr=13.75,100.5&directionsmode=driving',
        '_system',
      );
    });
  });
});
