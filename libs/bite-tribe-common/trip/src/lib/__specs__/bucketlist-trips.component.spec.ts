import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { Trip } from 'model';
import { getIonicConfig } from 'utils';
import { BucketlistTripsComponent } from '../bucketlist-trips.component';

/** See GitHub issue #2506. */
describe(BucketlistTripsComponent.name, () => {
  let fixture: ComponentFixture<BucketlistTripsComponent>;
  const trips: Trip[] = [
    {
      id: 'trip-a',
      userId: 'me',
      title: 'Bukhara 2025',
      startDate: '2025-05-01',
      endDate: '2025-05-09',
    },
    {
      id: 'trip-b',
      userId: 'me',
      title: 'Bukhara 2027',
      startDate: '2027-05-01',
    },
  ];

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { 'trip-since': 'Since {{date}}' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideIonicAngular(getIonicConfig()),
      ],
    });
    fixture = TestBed.createComponent(BucketlistTripsComponent);
  });

  it('offers "Plan a trip" and lists nothing without linked trips', () => {
    const planned: unknown[] = [];
    fixture.componentInstance.planTrip.subscribe(() => planned.push(true));
    fixture.detectChanges();

    (
      root().querySelector(
        '[data-testid="bucketlist-plan-trip"]',
      ) as HTMLElement
    ).click();

    expect(planned).toHaveLength(1);
    expect(root().querySelector('[data-testid="bucketlist-trips"]')).toBeNull();
  });

  it('lists each linked trip with its dates, and opens a tapped one', () => {
    const opened: string[] = [];
    fixture.componentInstance.openTrip.subscribe((id) => opened.push(id));
    fixture.componentRef.setInput('trips', trips);
    fixture.detectChanges();

    const rows = root().querySelectorAll<HTMLElement>(
      '[data-testid="bucketlist-trip"]',
    );
    rows[1].click();

    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Bukhara 2025');
    expect(rows[1].textContent).toContain('Since');
    expect(opened).toEqual(['trip-b']);
  });
});
