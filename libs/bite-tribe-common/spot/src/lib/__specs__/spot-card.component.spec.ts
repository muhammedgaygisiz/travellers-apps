import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { Bite, Spot } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { SpotCardComponent } from '../spot-card.component';

addNecessaryIcons();

@Injectable()
class EchoLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of({} as Translation);
  }
}

const spot = {
  placeId: 'jay-fai',
  name: 'Jay Fai',
  address: 'Bangkok',
} as Spot;

describe(SpotCardComponent.name, () => {
  let fixture: ComponentFixture<SpotCardComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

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
          loader: EchoLoader,
        }),
      ],
    });
    fixture = TestBed.createComponent(SpotCardComponent);
    fixture.componentRef.setInput('spot', spot);
  });

  it('shows an open spot with its address and distance', () => {
    fixture.componentRef.setInput('distance', '1.20');
    fixture.detectChanges();

    expect(root().textContent).toContain('Jay Fai');
    expect(root().textContent).toContain('Bangkok');
    expect(root().textContent).toContain('spot-card-badge');
    expect(root().textContent).toContain('spot-card-open');
    expect(root().querySelector('bt-distance')).not.toBeNull();
    expect(root().querySelector('ion-card.tried')).toBeNull();
  });

  it('names the Bite that tried it, without a distance', () => {
    fixture.componentRef.setInput('distance', '1.20');
    fixture.componentRef.setInput('bite', { name: 'Pad thai' } as Bite);
    fixture.componentRef.setInput('tried', true);
    fixture.detectChanges();

    expect(root().textContent).toContain('plan-tried-with');
    expect(root().textContent).not.toContain('spot-card-open');
    expect(root().querySelector('bt-distance')).toBeNull();
    expect(root().querySelector('ion-card.tried')).not.toBeNull();
  });

  it('opens on a tap and on Enter', () => {
    const open = vi.fn();
    fixture.componentInstance.cardClick.subscribe(open);
    fixture.detectChanges();
    const card = root().querySelector('ion-card') as HTMLElement;

    card.click();
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(open).toHaveBeenCalledTimes(2);
  });
});
