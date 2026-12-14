import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { Spot } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { SpotListComponent } from '../spot-list.component';

addNecessaryIcons();

@Injectable()
class EmptyLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of({} as Translation);
  }
}

const spot = (placeId: string, addedAtTimestamp: number): Spot => ({
  placeId,
  name: placeId,
  address: '',
  position: { latitude: 0, longitude: 0 },
  addedAt: '',
  addedAtTimestamp,
});

describe(SpotListComponent.name, () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        provideTransloco({
          config: {
            availableLangs: ['en'],
            defaultLang: 'en',
            missingHandler: { logMissingKey: false },
          },
          loader: EmptyLoader,
        }),
      ],
    });
  });

  it('lists the newest spot first and asks for a new one', () => {
    const fixture = TestBed.createComponent(SpotListComponent);
    fixture.componentRef.setInput('spots', [spot('old', 1), spot('new', 2)]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const add = vi.fn();
    fixture.componentInstance.addSpot.subscribe(add);

    const rows = [...root.querySelectorAll('[data-testid^="spot-"]')].map(
      (row) => row.getAttribute('data-testid'),
    );
    (root.querySelector('[data-testid="add-spot"]') as HTMLElement).click();

    expect(rows).toEqual(['spot-list', 'spot-new', 'spot-old']);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('shows only the button without spots', () => {
    const fixture = TestBed.createComponent(SpotListComponent);
    fixture.componentRef.setInput('spots', undefined);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="spot-list"]',
      ),
    ).toBeNull();
  });
});
