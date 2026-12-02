import { TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform, Type } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DietaryDisputeBadgeComponent } from '../dietary-dispute-badge.component';
import { DietaryDisputeLinkComponent } from '../dietary-dispute-link.component';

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
describe(DietaryDisputeBadgeComponent.name, () => {
  beforeEach(() => {
    withKeys(DietaryDisputeBadgeComponent);
    withKeys(DietaryDisputeLinkComponent);
  });

  const render = (inputs: {
    count?: number;
    marked?: boolean;
  }): HTMLElement => {
    const fixture = TestBed.createComponent(DietaryDisputeBadgeComponent);

    Object.entries(inputs).forEach(([name, value]) =>
      fixture.componentRef.setInput(name, value),
    );
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  };

  it('shows the count, and says it in words for screen readers', () => {
    const badge = render({ count: 2 }).querySelector(
      '[data-testid="dietary-dispute-badge"]',
    );

    expect(badge?.textContent).toContain('2');
    expect(badge?.querySelector('.sr-only')?.textContent).toContain(
      'dietary-dispute-summary-other',
    );
    expect(badge?.classList).not.toContain('badge-marked');
  });

  it('says a single dispute in the singular', () => {
    expect(
      render({ count: 1 }).querySelector('.sr-only')?.textContent,
    ).toContain('dietary-dispute-summary-one');
  });

  it('turns to the danger colour and says so once the label is marked', () => {
    const badge = render({ count: 3, marked: true }).querySelector(
      '[data-testid="dietary-dispute-badge"]',
    );

    expect(badge?.classList).toContain('badge-marked');
    expect(badge?.querySelector('.sr-only')?.textContent).toContain(
      'dietary-disputed-by-diners',
    );
  });

  it('renders nothing while nobody disagrees', () => {
    expect(
      render({ count: 0 }).querySelector(
        '[data-testid="dietary-dispute-badge"]',
      ),
    ).toBeNull();
  });

  it('the link asks for the sheet', () => {
    const fixture = TestBed.createComponent(DietaryDisputeLinkComponent);
    const clicks = jest.fn();
    fixture.componentInstance.disputeClick.subscribe(clicks);
    fixture.detectChanges();

    (
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="dietary-dispute-link"]',
      ) as HTMLButtonElement
    ).click();

    expect(clicks).toHaveBeenCalledTimes(1);
  });
});
