import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { Spot } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { SpotSheetComponent } from '../spot-sheet.component';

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

describe(SpotSheetComponent.name, () => {
  let fixture: ComponentFixture<SpotSheetComponent>;

  const click = (id: string): void =>
    (
      (fixture.nativeElement as HTMLElement).querySelector(
        `[data-testid="${id}"]`,
      ) as HTMLElement
    ).click();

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
    fixture = TestBed.createComponent(SpotSheetComponent);
  });

  it('is empty without a spot', () => {
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.spot-sheet'),
    ).toBeNull();
  });

  it('names the spot and hands on each action', () => {
    const navigate = vi.fn();
    const createBite = vi.fn();
    const remove = vi.fn();
    fixture.componentInstance.navigate.subscribe(navigate);
    fixture.componentInstance.createBite.subscribe(createBite);
    fixture.componentInstance.remove.subscribe(remove);
    fixture.componentRef.setInput('spot', spot);
    fixture.componentRef.setInput('distance', '0.45');
    fixture.detectChanges();

    click('spot-navigate');
    click('spot-create-bite');
    click('spot-remove');

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Jay Fai',
    );
    expect(navigate).toHaveBeenCalledWith(spot);
    expect(createBite).toHaveBeenCalledWith(spot);
    expect(remove).toHaveBeenCalledWith(spot);
  });

  it('leaves out the distance without a position', () => {
    fixture.componentRef.setInput('spot', spot);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('bt-distance'),
    ).toBeNull();
  });
});
