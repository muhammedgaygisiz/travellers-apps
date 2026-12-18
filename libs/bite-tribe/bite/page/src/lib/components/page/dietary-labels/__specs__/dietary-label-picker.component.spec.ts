import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { Pipe, PipeTransform } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { getIonicConfig } from 'utils';
import { DIETARY_LABELS, type DietaryLabel } from 'model';
import { DietaryLabelPickerComponent } from '../dietary-label-picker.component';

/** The key itself, so a spec can tell which sentence a node shows. */
@Pipe({ name: 'transloco' })
class KeyPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  getActiveLang: vi.fn(() => 'en'),
  config: { reRenderOnLangChange: vi.fn() },
  langChanges$: of(),
};

/** The Bite form's dietary label chips (GitHub issue #2195). */
describe(DietaryLabelPickerComponent.name, () => {
  let fixture: ComponentFixture<DietaryLabelPickerComponent>;
  let component: DietaryLabelPickerComponent;
  let emitted: DietaryLabel[][];

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const select = (labels: unknown[]): void => {
    fixture.componentRef.setInput('selected', labels);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });

    TestBed.overrideComponent(DietaryLabelPickerComponent, {
      remove: { imports: [TranslocoPipe] },
      add: { imports: [KeyPipe] },
    });

    fixture = TestBed.createComponent(DietaryLabelPickerComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.selectedChange.subscribe((labels) => emitted.push(labels));
    fixture.detectChanges();
  });

  it('offers one chip per label of the vocabulary', () => {
    const chips = Array.from(
      element().querySelectorAll('[data-testid^="bite-dietary-label-"]'),
      (chip) => chip.getAttribute('data-testid'),
    );

    expect(chips).toEqual(
      DIETARY_LABELS.map((label) => `bite-dietary-label-${label}`),
    );
  });

  it('adds a label in vocabulary order, and takes it off again', () => {
    select(['halal']);

    component.toggle('vegan');
    component.toggle('halal');

    expect(emitted).toEqual([['vegan', 'halal'], []]);
  });

  it('marks the picked labels, ignoring a value the vocabulary does not know', () => {
    select(['vegan', 'keto']);

    expect(component.isSelected('vegan')).toBe(true);
    expect(component.isSelected('halal')).toBe(false);

    component.toggle('halal');

    expect(emitted).toEqual([['vegan', 'halal']]);
  });

  it('shows the confirm-with-the-restaurant notice only while a high-risk label is picked', () => {
    const notice = (): Element | null =>
      element().querySelector('[data-testid="bite-dietary-labels-notice"]');

    select(['vegan']);
    expect(notice()).toBeNull();

    select(['vegan', 'gluten-free']);
    expect(notice()?.textContent).toContain('dietary-confirm-with-restaurant');
  });

  describe('what a label includes (#2557)', () => {
    const chip = (label: DietaryLabel): HTMLElement =>
      element().querySelector(
        `[data-testid="bite-dietary-label-${label}"]`,
      ) as HTMLElement;

    it('shows vegetarian and pescatarian ticked, muted and announced as included under vegan', () => {
      select(['vegan']);

      ['vegetarian', 'pescatarian'].forEach((label) => {
        const included = chip(label as DietaryLabel);

        expect(included.classList).toContain('included');
        expect(included.getAttribute('aria-disabled')).toBe('true');
        expect(included.getAttribute('aria-pressed')).toBeNull();
        expect(included.getAttribute('aria-label')).toBe(
          'bite-dietary-label-included-in',
        );
        expect(component.isSelected(label as DietaryLabel)).toBe(true);
      });
      expect(
        element().querySelector(
          '[data-testid="bite-dietary-labels-included-hint"]',
        ),
      ).not.toBeNull();
    });

    it('stores vegan alone, and ignores a tap on what it includes', () => {
      select(['vegetarian']);

      component.toggle('vegan');
      select(['vegan']);
      component.toggle('vegetarian');

      expect(emitted).toEqual([['vegan']]);
    });

    it('releases what vegan included once vegan is unpicked', () => {
      select(['vegan']);

      component.toggle('vegan');
      select([]);

      expect(emitted).toEqual([[]]);
      expect(chip('vegetarian').classList).not.toContain('included');
      expect(component.isSelected('vegetarian')).toBe(false);
    });

    it('drops a stored vegetarian along with vegan', () => {
      select(['vegan', 'vegetarian', 'halal']);

      component.toggle('vegan');

      expect(emitted).toEqual([['halal']]);
    });

    it('shows no included hint when nothing is included', () => {
      select(['pescatarian', 'halal']);

      expect(
        element().querySelector(
          '[data-testid="bite-dietary-labels-included-hint"]',
        ),
      ).toBeNull();
    });
  });
});
