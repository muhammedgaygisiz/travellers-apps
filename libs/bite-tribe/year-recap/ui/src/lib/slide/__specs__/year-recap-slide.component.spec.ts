import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { Bite, PublicUser, YearRecapSlide, YearRecapTotals } from 'model';
import { contrastRatio } from 'bite-tribe/share-image-ui';
import { YearRecapSlideComponent } from '../year-recap-slide.component';
import {
  YEAR_RECAP_SLIDE_STYLES,
  yearRecapSlideColours,
} from '../year-recap-slide-style';

const TOTALS: YearRecapTotals = {
  year: 2026,
  opensAtTimestamp: 0,
  closesAtTimestamp: 1,
  biteCount: 1940,
  countryCount: 41,
  cityCount: 1,
  updatedAtTimestamp: 0,
};
const bite = (id: string, fields: Partial<Bite> = {}): Bite =>
  ({
    id,
    name: `Dish ${id}`,
    place: 'Corner',
    city: 'Bern',
    image: `${id}.jpg`,
    imageStatus: 'uploaded',
    ...fields,
  }) as Bite;
const person = (userId: string, photoUrl = ''): PublicUser => ({
  userId,
  displayName: userId,
  email: '',
  photoUrl,
});

describe(YearRecapSlideComponent.name, () => {
  let fixture: ComponentFixture<YearRecapSlideComponent>;

  const show = (slide: YearRecapSlide, people: PublicUser[] = []): void => {
    fixture = TestBed.createComponent(YearRecapSlideComponent);
    fixture.componentRef.setInput('slide', slide);
    fixture.componentRef.setInput('totals', TOTALS);
    fixture.componentRef.setInput('people', people);
    fixture.detectChanges();
  };
  const text = (): string =>
    fixture.nativeElement.textContent.replace(/\s+/g, ' ').trim();
  const all = (selector: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(selector));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        YearRecapSlideComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              'year-recap-bites': 'Bites',
              'year-recap-bites-one': 'Bite',
              'year-recap-count-bites': '{{count}} Bites',
              'year-recap-countries': '{{count}} countries',
              'year-recap-countries-one': '{{count}} country',
              'year-recap-cities': '{{count}} cities',
              'year-recap-cities-one': '{{count}} city',
              'year-recap-together': '{{count}} Bites together',
              'year-recap-together-one': '{{count}} Bite together',
              'year-recap-type-foodLover': 'Food Lover',
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
    });
  });

  const year = (
    fields: Partial<Extract<YearRecapSlide, { kind: 'year' }>>,
  ): YearRecapSlide => ({
    kind: 'year',
    biteCount: 12,
    countryCount: 1,
    cityCount: 7,
    newestBite: bite('zopf', { name: 'Zopf' }),
    photoBites: [],
    ...fields,
  });

  it('says the year with singular and plural forms', () => {
    show(year({}));

    expect(text()).toContain('12 Bites');
    expect(text()).toContain('1 country · 7 cities');
  });

  it('names the dish and the city of a single Bite', () => {
    show(year({ biteCount: 1 }));

    expect(text()).toContain('1 Bite');
    expect(text()).toContain('Zopf · Bern');
  });

  it('leaves out countries and cities nobody knows yet', () => {
    show(year({ countryCount: 0, cityCount: 0 }));

    expect(text()).toMatch(/12 Bites$/);
  });

  it.each([
    [0, 0],
    [1, 1],
    [3, 3],
    [5, 4],
    [8, 6],
    [9, 9],
  ])('fills the grid without a hole: %i photos show %i', (photos, shown) => {
    show(
      year({
        photoBites: Array.from({ length: photos }, (_, i) => bite(`${i}`)),
      }),
    );

    expect(all('.grid bt-year-recap-photo')).toHaveLength(shown);
  });

  it('never shows a photo that was not accepted', () => {
    show({
      kind: 'bestDish',
      bite: bite('a', { rating: 4, imageStatus: 'refused' }),
    });
    expect(all('img')).toHaveLength(0);
    expect(all('ion-icon')).toHaveLength(5);

    show({
      kind: 'crowdFavourite',
      bite: bite('a', { thumbup: 2, mindblown: 1, imageStatus: 'refused' }),
      reactionCount: 3,
    });
    expect(all('img')).toHaveLength(0);
    expect(all('.reactions span').map((el) => el.textContent)).toEqual([
      '👍 2',
      '🤯 1',
    ]);
  });

  it('shows taste with a place, with tags, or with both', () => {
    show({ kind: 'taste', tags: [{ tag: 'ramen', biteCount: 3 }] });
    expect(text()).toContain('#ramen');
    expect(all('.spot')).toHaveLength(0);

    show({
      kind: 'taste',
      tags: [],
      place: { name: 'Zum Löffel', city: 'Cologne', biteCount: 5 },
    });
    expect(all('.tags')).toHaveLength(0);
    expect(text()).toContain('Cologne · 5 Bites');
  });

  it('names the foodie type', () => {
    show({
      kind: 'foodieType',
      foodieType: 'foodLover',
      countryCount: 1,
      cityCount: 1,
    });

    expect(text()).toContain('Food Lover');
  });

  it.each([
    ['globetrotter', 'foodie-globetrotter'],
    ['loyalRegular', 'foodie-loyal-regular'],
    ['explorer', 'foodie-explorer'],
    ['foodLover', 'foodie-food-lover'],
  ] as const)(
    'shows the character of a %s, and the logo when it does not load',
    (foodieType, file) => {
      show({ kind: 'foodieType', foodieType, countryCount: 1, cityCount: 1 });
      const sources = (): (string | null)[] =>
        all('.badge img').map((img) => img.getAttribute('src'));

      expect(sources()).toEqual([`assets/characters/${file}.svg`]);

      all('.badge img')[0].dispatchEvent(new Event('error'));
      fixture.detectChanges();

      expect(sources()).toEqual(['assets/icons/logo.svg']);
    },
  );

  it('names only the people it was given a profile for', () => {
    show(
      {
        kind: 'table',
        people: [
          { userId: 'ana', biteCount: 2 },
          { userId: 'unknown', biteCount: 2 },
          { userId: 'ben', biteCount: 1 },
        ],
      },
      [person('ana', 'ana.jpg'), person('ben')],
    );

    const people = all('[data-testid="year-recap-person"]');
    expect(people).toHaveLength(2);
    expect(people[0].textContent).toContain('2 Bites together');
    expect(people[1].textContent).toContain('1 Bite together');
    expect(all('.avatar img')).toHaveLength(1);

    all('.avatar img')[0].dispatchEvent(new Event('error'));
    expect(all('.avatar img')[0].hidden).toBe(true);
  });

  it("shows the tribe's totals with the seven characters and the logo", () => {
    show({ kind: 'tribe' });

    expect(all('.crew img')).toHaveLength(8);
    expect(text()).toContain('1,940 Bites');
    expect(text()).toContain('41 countries · 1 city');
  });

  it('has a text that can be read on every ground', () => {
    for (const kind of Object.keys(
      YEAR_RECAP_SLIDE_STYLES,
    ) as YearRecapSlide['kind'][]) {
      const { background, color } = yearRecapSlideColours(kind);

      for (const stop of background.match(/#[0-9A-F]{6}/gi) ?? []) {
        expect(contrastRatio(color, stop)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
