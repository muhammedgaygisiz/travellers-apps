import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform, Type } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { DietaryDisputeSheetComponent } from '../dietary-dispute-sheet.component';

@Pipe({ name: 'transloco' })
class KeyPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const withKeys = (component: Type<unknown>): void => {
  TestBed.overrideComponent(component, {
    remove: { imports: [TranslocoPipe] },
    add: { imports: [KeyPipe] },
  });
};

/** See GitHub issue #2414. */
describe(DietaryDisputeSheetComponent.name, () => {
  let fixture: ComponentFixture<DietaryDisputeSheetComponent>;
  let component: DietaryDisputeSheetComponent;
  const modal = { dismiss: jest.fn(async () => true) };

  const testIds = (prefix: string): string[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        `[data-testid^="${prefix}"]`,
      ),
    ).map((element) => element.getAttribute('data-testid') ?? '');

  beforeEach(async () => {
    modal.dismiss.mockClear();

    withKeys(DietaryDisputeSheetComponent);

    await TestBed.configureTestingModule({
      providers: [{ provide: ModalController, useValue: modal }],
    }).compileComponents();

    fixture = TestBed.createComponent(DietaryDisputeSheetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('labels', ['vegan', 'nut-free']);
    fixture.componentRef.setInput('ownDisputes', ['nut-free']);
    fixture.componentRef.setInput('tallies', {
      vegan: { dispute: 1 },
      'nut-free': { dispute: 3 },
    });
    fixture.detectChanges();
  });

  it('opens with how many diners disagree with each label', () => {
    const summary = (label: string): string =>
      (fixture.nativeElement as HTMLElement)
        .querySelector(`[data-testid="dietary-dispute-summary-${label}"] dd`)
        ?.textContent?.trim() ?? '';

    expect(testIds('dietary-dispute-summary-')).toEqual([
      'dietary-dispute-summary-vegan',
      'dietary-dispute-summary-nut-free',
    ]);
    expect(summary('vegan')).toBe('dietary-dispute-summary-one');
    expect(summary('nut-free')).toBe('dietary-dispute-summary-other');
  });

  it('says nobody disagrees with a label no diner disputed', () => {
    fixture.componentRef.setInput('tallies', { 'nut-free': { dispute: 3 } });
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('[data-testid="dietary-dispute-summary-vegan"] dd')
        ?.textContent?.trim(),
    ).toBe('dietary-dispute-summary-none');
  });

  it('lists only the target labels, and says which the diner disputed', () => {
    expect(testIds('dietary-dispute-label-')).toEqual([
      'dietary-dispute-label-vegan',
      'dietary-dispute-label-nut-free',
    ]);
    expect(testIds('dietary-dispute-own-')).toEqual([
      'dietary-dispute-own-nut-free',
    ]);
  });

  it('offers a ticked label only the reasons that fit it', () => {
    component.toggle('vegan', true);
    component.toggle('nut-free', true);
    fixture.detectChanges();

    expect(testIds('dietary-dispute-reason-vegan-')).toEqual([
      'dietary-dispute-reason-vegan-animal-product',
      'dietary-dispute-reason-vegan-staff-said-not',
      'dietary-dispute-reason-vegan-other',
    ]);
    expect(testIds('dietary-dispute-reason-nut-free-')).toEqual([
      'dietary-dispute-reason-nut-free-allergen',
      'dietary-dispute-reason-nut-free-got-sick',
      'dietary-dispute-reason-nut-free-staff-said-not',
      'dietary-dispute-reason-nut-free-other',
    ]);
  });

  it('sends once every ticked label has a reason', () => {
    expect(component.canSend()).toBe(false);

    component.toggle('vegan', true);
    component.toggle('nut-free', true);
    component.choose('vegan', 'animal-product');

    expect(component.canSend()).toBe(false);

    component.choose('nut-free', 'got-sick');
    component.note.set('  Peanuts on top  ');
    component.send();

    expect(modal.dismiss).toHaveBeenCalledWith(
      {
        choices: [
          { label: 'vegan', reason: 'animal-product' },
          { label: 'nut-free', reason: 'got-sick' },
        ],
        note: 'Peanuts on top',
      },
      'confirm',
    );
  });

  it('sends nothing while a ticked label still lacks a reason', () => {
    component.toggle('vegan', true);
    component.send();

    expect(modal.dismiss).not.toHaveBeenCalled();
  });

  it('keeps a chosen reason when its label is ticked again, and shows it chosen', () => {
    component.toggle('vegan', true);
    component.choose('vegan', 'animal-product');
    component.toggle('vegan', true);
    fixture.detectChanges();

    expect(component.picked()).toEqual({ vegan: 'animal-product' });
    expect(
      (
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="dietary-dispute-reasons-vegan"]',
        ) as HTMLElement & { value?: unknown }
      ).value,
    ).toBe('animal-product');
  });

  it('refuses a reason that does not fit the label', () => {
    component.toggle('vegan', true);
    component.choose('vegan', 'got-sick');

    expect(component.canSend()).toBe(false);
  });

  it('drops a label the diner unticks', () => {
    component.toggle('vegan', true);
    component.choose('vegan', 'other');
    component.toggle('nut-free', true);
    component.toggle('nut-free', false);
    component.send();

    expect(modal.dismiss).toHaveBeenCalledWith(
      { choices: [{ label: 'vegan', reason: 'other' }] },
      'confirm',
    );
  });

  it('starts with the tapped label ticked', () => {
    const tapped = TestBed.createComponent(DietaryDisputeSheetComponent);
    tapped.componentRef.setInput('labels', ['vegan', 'nut-free']);
    tapped.componentRef.setInput('preselected', 'nut-free');
    tapped.detectChanges();

    expect(tapped.componentInstance.picked()).toEqual({ 'nut-free': null });
  });

  it('ticks nothing for a tapped label the target does not carry', () => {
    const tapped = TestBed.createComponent(DietaryDisputeSheetComponent);
    tapped.componentRef.setInput('labels', ['vegan']);
    tapped.componentRef.setInput('preselected', 'halal');
    tapped.detectChanges();

    expect(tapped.componentInstance.picked()).toEqual({});
  });

  it('cancels without a result', () => {
    component.cancel();

    expect(modal.dismiss).toHaveBeenCalledWith(undefined, 'cancel');
  });
});
