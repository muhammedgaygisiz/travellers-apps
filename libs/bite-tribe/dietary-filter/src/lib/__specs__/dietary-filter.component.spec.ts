import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DietaryFilterComponent } from '../dietary-filter.component';

@Pipe({ name: 'transloco' })
class KeyPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

/** See GitHub issue #2200. */
describe(DietaryFilterComponent.name, () => {
  beforeEach(() => {
    TestBed.overrideComponent(DietaryFilterComponent, {
      remove: { imports: [TranslocoPipe] },
      add: { imports: [KeyPipe] },
    });
  });

  const render = (
    inputs: Record<string, unknown>,
  ): ComponentFixture<DietaryFilterComponent> => {
    const fixture = TestBed.createComponent(DietaryFilterComponent);

    Object.entries(inputs).forEach(([name, value]) =>
      fixture.componentRef.setInput(name, value),
    );
    fixture.detectChanges();

    return fixture;
  };

  const chipOf = (element: HTMLElement): HTMLElement | null =>
    element.querySelector('[data-testid="dietary-filter-chip"]');

  it('renders nothing for a member without a label among their choices', () => {
    const fixture = render({ labels: [] });

    expect(chipOf(fixture.nativeElement)).toBeNull();
  });

  it('names the choices while the filter is on', () => {
    const fixture = render({
      labels: ['vegan', 'gluten-free'],
      settings: { enabled: true, source: 'reported' },
    });
    const chip = chipOf(fixture.nativeElement);

    expect(chip?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'dietary-label-vegan · dietary-label-gluten-free',
    );
    expect(chip?.getAttribute('aria-pressed')).toBe('true');
    expect(chip?.classList).not.toContain('off');
  });

  it('shows no text once switched off, and names the state for screen readers', () => {
    const fixture = render({
      labels: ['vegan'],
      settings: { enabled: false, source: 'reported' },
    });
    const chip = chipOf(fixture.nativeElement);

    expect(chip?.textContent?.trim()).toBe('');
    expect(chip?.getAttribute('aria-label')).toBe('dietary-filter-off');
    expect(chip?.getAttribute('aria-pressed')).toBe('false');
  });

  // Off, the chip stays solid and strikes its leaf through: an outlined,
  // see-through chip looked broken with the feed scrolling behind it.
  it('strikes the leaf through rather than outlining the chip when off', () => {
    const fixture = render({
      labels: ['vegan'],
      settings: { enabled: false, source: 'reported' },
    });
    const chip = chipOf(fixture.nativeElement);

    expect(chip?.classList).toContain('off');
    expect(chip?.classList).not.toContain('chip-outline');
  });

  it('opens the sheet from the chip', () => {
    const fixture = render({ labels: ['vegan'] });

    chipOf(fixture.nativeElement)?.click();

    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('sends a known source and ignores anything else', () => {
    const fixture = render({ labels: ['vegan'] });
    const sources: string[] = [];

    fixture.componentInstance.sourceChange.subscribe((source) =>
      sources.push(source),
    );
    fixture.componentInstance.emitSource('declared');
    fixture.componentInstance.emitSource('everything');

    expect(sources).toEqual(['declared']);
  });
});
