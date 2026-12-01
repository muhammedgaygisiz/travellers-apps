import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { TripPickerComponent } from '../trip-picker';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

describe(TripPickerComponent.name, () => {
  let fixture: ComponentFixture<TripPickerComponent>;

  const byTestId = (id: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideIonicAngular()] })
      .overrideComponent(TripPickerComponent, {
        remove: { imports: [PageComponent, TranslocoPipe] },
        add: {
          imports: [MockTranslocoPipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TripPickerComponent);
  });

  it('offers trips with Bites only, newest first, and picks one', () => {
    fixture.componentRef.setInput('trips', [
      {
        tripId: 'old',
        title: 'Italy',
        startDate: '2026-04-03',
        endDate: '2026-04-12',
        biteCount: 14,
        postCount: 1,
      },
      {
        tripId: 'empty',
        title: 'Planned',
        startDate: '2027-01-01',
        biteCount: 0,
        postCount: 0,
      },
      {
        tripId: 'new',
        title: 'Southeast Asia',
        startDate: '2026-11-02',
        biteCount: 38,
        postCount: 2,
      },
    ]);
    fixture.detectChanges();
    const picked: string[] = [];
    fixture.componentInstance.pickTrip.subscribe((id) => picked.push(id));

    const rows = byTestId('blog-trip');
    expect(rows.map((row) => row.querySelector('h2')?.textContent)).toEqual([
      'Southeast Asia',
      'Italy',
    ]);
    expect(rows[0].textContent).toContain('blog-trip-ongoing');

    rows[1].click();
    expect(picked).toEqual(['old']);
  });

  it('sends a creator without a usable trip to the BiteTribe app', () => {
    fixture.componentRef.setInput('trips', [
      {
        tripId: 'empty',
        title: 'Planned',
        startDate: '2027-01-01',
        biteCount: 0,
        postCount: 0,
      },
    ]);
    fixture.componentRef.setInput('biteTribeUrl', 'https://bitetribe.app');
    fixture.detectChanges();

    expect(byTestId('blog-no-trips')).toHaveLength(1);
    expect(
      (byTestId('blog-open-bitetribe')[0] as HTMLIonButtonElement).href,
    ).toBe('https://bitetribe.app');
  });

  it('shows nothing to pick while loading', () => {
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    expect(byTestId('blog-trips')).toHaveLength(0);
    expect(byTestId('blog-no-trips')).toHaveLength(0);
  });
});
