import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { Bite, YearRecapCard } from 'model';
import { YearRecapCardComponent } from '../year-recap-card.component';

const photo = { id: 'a', image: 'a.jpg' } as Bite;

describe(YearRecapCardComponent.name, () => {
  const show = (
    card: YearRecapCard,
  ): { element: HTMLElement; opened: ReturnType<typeof vi.fn> } => {
    const fixture = TestBed.createComponent(YearRecapCardComponent);
    const opened = vi.fn();
    fixture.componentRef.setInput('card', card);
    fixture.componentInstance.openRecap.subscribe(opened);
    fixture.detectChanges();

    return { element: fixture.nativeElement, opened };
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        YearRecapCardComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              'year-recap-title': 'Your {{year}} in Bites',
              'year-recap-card-tribe-title': "The tribe's {{year}}",
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
    });
  });

  it("shows the member's year with their photos, and opens it", () => {
    const { element, opened } = show({
      year: 2026,
      hasBites: true,
      photoBites: [photo],
    });

    expect(element.textContent).toContain('Your 2026 in Bites');
    expect(element.querySelectorAll('bt-year-recap-photo')).toHaveLength(1);

    element.querySelector('button')?.click();
    expect(opened).toHaveBeenCalled();
  });

  it("shows the tribe's year with the logo without a Bite", () => {
    const { element } = show({ year: 2026, hasBites: false, photoBites: [] });

    expect(element.textContent).toContain("The tribe's 2026");
    expect(element.querySelector('img')?.getAttribute('src')).toBe(
      'assets/icons/logo.svg',
    );
  });

  it('leaves the box empty when a photo cannot be loaded', async () => {
    const fixture = TestBed.createComponent(YearRecapCardComponent);
    fixture.componentRef.setInput('card', {
      year: 2026,
      hasBites: true,
      photoBites: [photo],
    });
    fixture.detectChanges();

    fixture.nativeElement
      .querySelector('img')
      .dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
  });
});
