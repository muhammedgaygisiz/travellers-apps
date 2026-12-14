import { inject, Injectable } from '@angular/core';
import { AppLauncher } from '@capacitor/app-launcher';
import { AlertController, Platform } from '@ionic/angular';

/** A place to get directions to: a Bite's or a spot's (issue #2503). */
export interface NavigationTarget {
  name?: string;
  position?: { latitude: number; longitude: number };
}

/**
 * Opens the maps app with directions to a place. iOS opens Apple Maps, or
 * offers Google Maps beside it when that is installed; Android hands a geo URL
 * to the system chooser; the web opens Google Maps in a new tab.
 *
 * Moved out of the Bite page so a trip's spot sheet navigates the same way.
 */
@Injectable({ providedIn: 'root' })
export class PlaceNavigationService {
  private readonly platform = inject(Platform);
  private readonly alertController = inject(AlertController);

  async open(target: NavigationTarget): Promise<void> {
    if (!target.position) {
      return;
    }

    const { latitude, longitude } = target.position;
    const destination = `${latitude},${longitude}`;

    if (this.platform.is('ios')) {
      const appleMapsUrl = `maps://?daddr=${destination}`;
      const googleMapsUrl = `comgooglemaps://?daddr=${destination}&directionsmode=driving`;

      try {
        if (await this.isGoogleMapsInstalled()) {
          await this.letUserChooseWhichMapToOpen(appleMapsUrl, googleMapsUrl);
          return;
        }
      } catch {
        // Apple Maps is always there; fall through to it.
      }

      window.open(appleMapsUrl, '_system');
      return;
    }

    if (this.platform.is('android')) {
      const label = encodeURIComponent(target.name || 'Destination');
      window.open(`geo:0,0?q=${destination}(${label})`, '_system');
      return;
    }

    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${destination}`,
      '_blank',
    );
  }

  private async isGoogleMapsInstalled(): Promise<boolean> {
    const result = await AppLauncher.canOpenUrl({ url: 'comgooglemaps://' });
    return result.value;
  }

  private async letUserChooseWhichMapToOpen(
    appleMapsUrl: string,
    googleMapsUrl: string,
  ): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Choose Navigation App',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Apple Maps',
          handler: (): void => {
            window.open(appleMapsUrl, '_system');
          },
        },
        {
          text: 'Google Maps',
          handler: (): void => {
            window.open(googleMapsUrl, '_system');
          },
        },
      ],
    });

    await alert.present();
  }
}
