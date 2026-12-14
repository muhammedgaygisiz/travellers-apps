import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { Bite } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { DishCardComponent } from '../dish-card.component';

addNecessaryIcons();

@Injectable()
class EchoLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of({} as Translation);
  }
}

const bite = {
  id: 'pad-thai',
  name: 'Pad thai',
  place: 'Thip Samai',
  position: { latitude: 13.75, longitude: 100.5 },
} as Bite;

/** See GitHub issue #2506. */
describe(DishCardComponent.name, () => {
  let fixture: ComponentFixture<DishCardComponent>;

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
    fixture = TestBed.createComponent(DishCardComponent);
    fixture.componentRef.setInput('bite', bite);
    fixture.detectChanges();
  });

  it('shows the Bite with a dish badge that says it is not tried yet', () => {
    expect(root().textContent).toContain('Pad thai');
    const badge = root().querySelector('[data-testid="plan-dish-open"]');
    expect(badge?.textContent).toContain('plan-dish-badge');
    expect(badge?.textContent).toContain('spot-card-open');
  });

  it('passes a tap on the card on as the Bite', () => {
    const clicked: Bite[] = [];
    fixture.componentInstance.biteClick.subscribe((value) =>
      clicked.push(value),
    );

    (root().querySelector('ion-card') as HTMLElement).click();

    expect(clicked).toEqual([bite]);
  });
});
