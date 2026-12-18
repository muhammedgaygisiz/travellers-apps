import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import {
  DietaryDisputeBadgeComponent,
  DietaryDisputeLinkComponent,
} from 'bite-tribe/dietary-vote';
import { BiteDietaryComponent } from '../bite-dietary.component';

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

/** A Bite's dietary labels, each naming its source (GitHub issue #2195). */
describe(BiteDietaryComponent.name, () => {
  let fixture: ComponentFixture<BiteDietaryComponent>;

  const render = (inputs: {
    creatorLabels?: unknown;
    disputedLabels?: unknown;
    restaurantLabels?: string[];
    restaurantOptions?: string[];
    tallies?: Record<string, { dispute: number }>;
    canDispute?: boolean;
  }): HTMLElement => {
    Object.entries(inputs).forEach(([name, value]) =>
      fixture.componentRef.setInput(name, value),
    );
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  };

  const testIds = (element: HTMLElement, prefix: string): string[] =>
    Array.from(
      element.querySelectorAll(`[data-testid^="${prefix}"]`),
      (node) => node.getAttribute('data-testid') ?? '',
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });

    [
      BiteDietaryComponent,
      DietaryDisputeBadgeComponent,
      DietaryDisputeLinkComponent,
    ].forEach((component) =>
      TestBed.overrideComponent(component, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [KeyPipe] },
      }),
    );

    fixture = TestBed.createComponent(BiteDietaryComponent);
  });

  it("shows the creator's labels as the creator's claim, dropping unknown values", () => {
    const element = render({ creatorLabels: ['halal', 'keto', 'vegan'] });

    expect(testIds(element, 'bite-dietary-creator-label-')).toEqual([
      'bite-dietary-creator-label-vegan',
      'bite-dietary-creator-label-halal',
    ]);
    expect(
      element.querySelector('[data-testid="bite-dietary-creator-source"]')
        ?.textContent,
    ).toContain('dietary-claimed-by-creator');
    expect(
      element.querySelector('[data-testid="bite-dietary-restaurant"]'),
    ).toBeNull();
  });

  it('shows vegan without the vegetarian it includes, from either source (#2557)', () => {
    const element = render({
      creatorLabels: ['vegan', 'vegetarian'],
      restaurantLabels: ['vegan', 'vegetarian', 'pescatarian'],
      restaurantOptions: ['vegetarian'],
    });

    expect(testIds(element, 'bite-dietary-creator-label-')).toEqual([
      'bite-dietary-creator-label-vegan',
    ]);
    expect(testIds(element, 'bite-dietary-restaurant-label-')).toEqual([
      'bite-dietary-restaurant-label-vegan',
    ]);
    expect(testIds(element, 'bite-dietary-restaurant-option-')).toEqual([]);
  });

  it('keeps showing an included label diners disputed (#2557)', () => {
    const element = render({
      creatorLabels: ['vegan', 'vegetarian'],
      disputedLabels: ['vegetarian'],
    });

    expect(testIds(element, 'bite-dietary-creator-label-')).toEqual([
      'bite-dietary-creator-label-vegan',
      'bite-dietary-creator-label-vegetarian',
    ]);
  });

  it('shows both sources side by side, and neither replaces the other', () => {
    const element = render({
      creatorLabels: ['vegan'],
      restaurantLabels: ['vegan', 'halal'],
      restaurantOptions: ['gluten-free', 'halal'],
    });

    expect(testIds(element, 'bite-dietary-creator-label-')).toEqual([
      'bite-dietary-creator-label-vegan',
    ]);
    expect(testIds(element, 'bite-dietary-restaurant-label-')).toEqual([
      'bite-dietary-restaurant-label-vegan',
      'bite-dietary-restaurant-label-halal',
    ]);
    expect(testIds(element, 'bite-dietary-restaurant-option-')).toEqual([
      'bite-dietary-restaurant-option-gluten-free',
    ]);
    expect(
      element.querySelector('[data-testid="bite-dietary-restaurant-source"]')
        ?.textContent,
    ).toContain('dietary-restaurant-says');
  });

  it('adds the notice to a high-risk label only the creator claims', () => {
    const notice = (element: HTMLElement): Element | null =>
      element.querySelector('[data-testid="bite-dietary-notice"]');

    expect(notice(render({ creatorLabels: ['vegan'] }))).toBeNull();
    expect(
      notice(render({ creatorLabels: ['vegan', 'nut-free'] }))?.textContent,
    ).toContain('dietary-confirm-with-restaurant');
    // The restaurant declares it too, so the creator is not its only source.
    expect(
      notice(
        render({
          creatorLabels: ['vegan', 'nut-free'],
          restaurantLabels: ['nut-free'],
        }),
      ),
    ).toBeNull();
  });

  describe('disputes (GitHub issue #2414)', () => {
    const chip = (element: HTMLElement, label: string): HTMLElement | null =>
      element.querySelector(
        `[data-testid="bite-dietary-creator-label-${label}"]`,
      );

    it("carries each label's dispute count inside its own chip", () => {
      const element = render({
        creatorLabels: ['vegan', 'halal'],
        tallies: { halal: { dispute: 2 } },
      });

      expect(
        chip(element, 'halal')?.querySelector(
          '[data-testid="dietary-dispute-badge"]',
        )?.textContent,
      ).toContain('2');
      expect(
        chip(element, 'vegan')?.querySelector(
          '[data-testid="dietary-dispute-badge"]',
        ),
      ).toBeNull();
    });

    it('strikes a marked label through, and keeps it the creator claim', () => {
      const element = render({
        creatorLabels: ['vegan', 'halal'],
        disputedLabels: ['halal', 'nut-free'],
        tallies: { halal: { dispute: 3 } },
      });

      expect(testIds(element, 'bite-dietary-creator-label-')).toEqual([
        'bite-dietary-creator-label-vegan',
        'bite-dietary-creator-label-halal',
      ]);
      expect(chip(element, 'halal')?.classList).toContain(
        'dietary-label-disputed',
      );
      expect(chip(element, 'vegan')?.classList).not.toContain(
        'dietary-label-disputed',
      );
      expect(
        chip(element, 'halal')?.querySelector('.badge-marked'),
      ).not.toBeNull();
    });

    it('opens the sheet on the tapped label, and on none from the link', () => {
      const clicks = vi.fn();

      fixture.componentInstance.disputeClick.subscribe(clicks);
      const element = render({
        creatorLabels: ['vegan', 'halal'],
        canDispute: true,
      });

      (chip(element, 'halal') as HTMLButtonElement).click();
      element
        .querySelector<HTMLButtonElement>(
          '[data-testid="dietary-dispute-link"]',
        )
        ?.click();

      expect(clicks.mock.calls).toEqual([['halal'], [undefined]]);
    });

    it('offers no tap and no link where the viewer may not dispute', () => {
      const element = render({ creatorLabels: ['vegan'] });

      expect(chip(element, 'vegan')?.tagName).toBe('SPAN');
      expect(element.querySelectorAll('button')).toHaveLength(0);
      expect(
        element.querySelector('[data-testid="dietary-dispute-link"]'),
      ).toBeNull();
    });
  });

  it('renders nothing when neither source has a label', () => {
    const element = render({ creatorLabels: undefined });

    expect(element.querySelector('.dietary')).toBeNull();
  });
});
