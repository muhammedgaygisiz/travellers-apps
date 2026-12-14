import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { PlanItem } from 'bite-tribe/home-data-access';
import type { Bite, Spot } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { PlanListComponent } from '../plan-list.component';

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
const bite = { id: 'b', name: 'Pad thai', place: 'Thip Samai' } as Bite;

const items: PlanItem[] = [
  { kind: 'spot', key: 'spot:open', spot, distance: '1.20', tried: false },
  { kind: 'bite', key: 'bite:open', bite, distance: '0.40', tried: false },
  { kind: 'spot', key: 'spot:tried', spot, bite, tried: true },
  { kind: 'bite', key: 'bite:tried', bite, tried: true },
];

describe(PlanListComponent.name, () => {
  let fixture: ComponentFixture<PlanListComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const rows = (): string[] =>
    [...root().querySelectorAll('.plan-card')].map(
      (row) => row.getAttribute('data-testid') ?? '',
    );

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
    fixture = TestBed.createComponent(PlanListComponent);
  });

  it('shows only "Add spot" for an empty plan', () => {
    const add = vi.fn();
    fixture.componentInstance.addSpot.subscribe(add);
    fixture.detectChanges();

    (root().querySelector('[data-testid="add-spot"]') as HTMLElement).click();

    expect(root().querySelector('[data-testid="plan-list"]')).toBeNull();
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('lists what is still to try, then what was tried', () => {
    fixture.componentRef.setInput('items', [
      items[2],
      items[0],
      items[3],
      items[1],
    ]);
    fixture.detectChanges();

    expect(rows()).toEqual([
      'spot:open',
      'bite:open',
      'spot:tried',
      'bite:tried',
    ]);
    expect(root().querySelector('[data-testid="plan-tried"]')).not.toBeNull();
    expect(root().querySelectorAll('.plan-card.tried')).toHaveLength(2);
    // Every tried item wears the Bucket List's tick; a saved dish still to
    // try says so, like a spot (issue #2506).
    expect(root().querySelectorAll('.tried-badge')).toHaveLength(2);
    expect(
      root().querySelectorAll('[data-testid="plan-dish-open"]'),
    ).toHaveLength(1);
    expect(
      root().querySelector('[data-testid="bite:open"] bt-dish-card'),
    ).not.toBeNull();
    expect(root().textContent).toContain('plan-tried-with');
    expect(root().querySelectorAll('bt-distance')).toHaveLength(2);
  });

  it('has no tried heading while nothing was tried', () => {
    fixture.componentRef.setInput('items', [items[0]]);
    fixture.detectChanges();

    expect(root().querySelector('[data-testid="plan-tried"]')).toBeNull();
  });

  it('opens the item tapped', () => {
    const open = vi.fn();
    fixture.componentInstance.openItem.subscribe(open);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    (
      root().querySelector('[data-testid="spot:open"] ion-card') as HTMLElement
    ).click();
    (
      root().querySelector('[data-testid="bite:open"] ion-card') as HTMLElement
    ).click();

    expect(open).toHaveBeenNthCalledWith(1, items[0]);
    expect(open).toHaveBeenNthCalledWith(2, {
      ...items[1],
      bite: { ...bite, distance: '0.40' },
    });
  });
});
