import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { Bite, TribeSlot, TribeSlotBite } from 'model';
import { TribeSlotComponent } from '../tribe-slot.component';

/**
 * The strings these tests read, really translated: a missing key renders as
 * the key itself, which would pass an assertion that proves nothing. The
 * `-one` forms differ from the others here so a test can tell which was used.
 */
const EN = {
  'your-tribe': 'Your tribe',
  'tribe-slot-new-title': '{{count}} new from your tribe',
  'tribe-slot-new-title-one': 'One new from your tribe',
  'tribe-slot-new': 'New',
  'tribe-slot-see-all': 'See all',
  'tribe-slot-find-people': 'Find people to follow',
  'tribe-slot-someone': 'Someone from your tribe',
  'tribe-slot-nearby': 'Your tribe has {{count}} Bites within {{radius}}',
  'tribe-slot-nearby-one': 'Your tribe has {{count}} Bite within {{radius}}',
  'tribe-slot-far-place': '{{name}} ate in {{place}} {{age}}',
  'tribe-slot-far': '{{name}} ate {{age}}',
};

const DAY_MS = 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

const railBite = (id: string, isNew = false): TribeSlotBite => ({
  bite: { id, name: `Dish ${id}`, image: '' } as Bite,
  author: { userId: `u-${id}`, displayName: `Author ${id}` },
  distanceInM: 1234,
  ageMs: (isNew ? 1 : 5) * HOUR_MS,
  isNew,
  timeLeft: isNew ? 23 / 24 : 19 / 24,
});

describe(TribeSlotComponent.name, () => {
  let fixture: ComponentFixture<TribeSlotComponent>;

  const root = (): HTMLElement =>
    fixture.debugElement.nativeElement as HTMLElement;
  const all = (testId: string): HTMLElement[] => [
    ...root().querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`),
  ];
  const one = (testId: string): HTMLElement | undefined => all(testId)[0];

  const render = async (
    slot: TribeSlot,
    inputs: Partial<Record<keyof TribeSlotComponent, unknown>> = {},
  ): Promise<void> => {
    fixture.componentRef.setInput('slot', slot);
    Object.entries(inputs).forEach(([name, value]) =>
      fixture.componentRef.setInput(name, value),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TribeSlotComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: EN },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TribeSlotComponent);
  });

  describe('the rail', () => {
    it('is headed with the new count and marks only the new Bites', async () => {
      await render({
        state: 'rail',
        newCount: 1,
        bites: [railBite('a', true), railBite('b'), railBite('c')],
      });

      expect(one('tribe-slot')?.dataset['state']).toBe('rail');
      expect(root().textContent).toContain('One new from your tribe');
      expect(all('tribe-slot-bite').map((el) => el.dataset['biteId'])).toEqual([
        'a',
        'b',
        'c',
      ]);
      expect(all('tribe-slot-new')).toHaveLength(1);
      expect(root().textContent).toContain('Author a');
      expect(root().textContent).toContain('1.2 km');
      expect(one('tribe-slot-find-people')).toBeUndefined();
    });

    it('uses the plural heading for more than one new Bite', async () => {
      await render({
        state: 'rail',
        newCount: 4,
        bites: [railBite('a', true)],
      });

      expect(root().textContent).toContain('4 new from your tribe');
    });

    it('ends with a card offering people to follow under three Bites', async () => {
      const findPeople = jest.fn();
      fixture.componentInstance.findPeople.subscribe(findPeople);

      await render({
        state: 'rail',
        newCount: 1,
        bites: [railBite('a', true)],
      });
      one('tribe-slot-find-people')?.click();

      expect(findPeople).toHaveBeenCalled();
    });

    it('names someone from the tribe when the author cannot be read', async () => {
      await render({
        state: 'rail',
        newCount: 1,
        bites: [{ ...railBite('a', true), author: { userId: 'x' } }],
      });

      expect(root().textContent).toContain('Someone from your tribe');
    });

    it('opens a Bite and See all', async () => {
      const biteClick = jest.fn();
      const seeAll = jest.fn();
      fixture.componentInstance.biteClick.subscribe(biteClick);
      fixture.componentInstance.seeAll.subscribe(seeAll);

      await render({
        state: 'rail',
        newCount: 1,
        bites: [railBite('a', true)],
      });
      one('tribe-slot-bite')?.click();
      one('tribe-slot-see-all')?.click();

      expect(biteClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a' }),
      );
      expect(seeAll).toHaveBeenCalled();
    });

    it('shows the published photo of a Bite uploaded since the Storage migration', async () => {
      await render({
        state: 'rail',
        newCount: 1,
        bites: [
          {
            ...railBite('a', true),
            bite: {
              id: 'a',
              image: '',
              imagePath: 'https://storage.example/a.jpg',
            } as Bite,
          },
        ],
      });

      expect(root().querySelector('img')?.getAttribute('src')).toBe(
        'https://storage.example/a.jpg',
      );
    });

    it('still shows the photo of a Bite from before the migration', async () => {
      await render({
        state: 'rail',
        newCount: 1,
        bites: [
          { ...railBite('a', true), bite: { id: 'a', image: 'x.jpg' } as Bite },
        ],
      });

      expect(root().querySelector('img')?.getAttribute('src')).toBe('x.jpg');
    });

    it('says how long ago each Bite was posted', async () => {
      await render({
        state: 'rail',
        newCount: 1,
        bites: [railBite('a', true), railBite('b')],
      });

      const texts = all('tribe-slot-bite').map((el) => el.textContent ?? '');
      expect(texts[0]).toContain('1 hour ago');
      expect(texts[1]).toContain('5 hours ago');
    });

    it('rings each photo with the share of its 24 hours left', async () => {
      await render({
        state: 'rail',
        newCount: 2,
        bites: [
          { ...railBite('a', true), timeLeft: 1 },
          { ...railBite('b'), timeLeft: 0.25 },
        ],
      });

      expect(
        all('tribe-slot-ring').map((ring) =>
          ring.getAttribute('stroke-dasharray'),
        ),
      ).toEqual(['100 100', '25 100']);
    });

    it('gives a far Bite its city, then its country, instead of a distance', async () => {
      const { distanceInM: _distance, ...far } = railBite('a', true);
      await render({
        state: 'rail',
        newCount: 2,
        bites: [
          { ...far, bite: { ...far.bite, city: 'Lisbon' } as Bite },
          {
            ...far,
            bite: { ...far.bite, id: 'b', country: 'Portugal' } as Bite,
          },
        ],
      });

      expect(
        all('tribe-slot-place').map((el) => el.textContent?.trim()),
      ).toEqual(['Lisbon', 'Portugal']);
    });

    it('falls back to an icon when a photo does not load', async () => {
      await render({
        state: 'rail',
        newCount: 1,
        bites: [
          { ...railBite('a', true), bite: { id: 'a', image: 'x.jpg' } as Bite },
        ],
      });

      root().querySelector('img')?.dispatchEvent(new Event('error'));
      fixture.detectChanges();

      expect(root().querySelector('img')).toBeNull();
    });
  });

  it('shows the nearby count with the faces and the radius', async () => {
    await render({
      state: 'nearby',
      count: 1,
      authors: [{ userId: 'ana', photoUrl: 'ana.jpg' }, { userId: 'ben' }],
    });

    expect(one('tribe-slot')?.dataset['state']).toBe('nearby');
    expect(one('tribe-slot-text')?.textContent).toContain(
      'Your tribe has 1 Bite within 10 km',
    );
    expect(root().querySelectorAll('.tribe-slot__avatar')).toHaveLength(2);
  });

  it('opens Your tribe from anywhere on the one-line banner', async () => {
    const seeAll = jest.fn();
    fixture.componentInstance.seeAll.subscribe(seeAll);
    await render({ state: 'nearby', count: 2, authors: [{ userId: 'ana' }] });

    const banner = one('tribe-slot-see-all');
    expect(banner?.tagName).toBe('BUTTON');
    expect(banner?.contains(one('tribe-slot-text') ?? null)).toBe(true);

    one('tribe-slot-text')?.click();

    expect(seeAll).toHaveBeenCalledTimes(1);
  });

  describe('far away', () => {
    const farBite = (extra: Partial<Bite>): Bite =>
      ({
        id: 'f',
        name: 'Schnitzel',
        createdAt: new Date(Date.now() - 3 * DAY_MS).toISOString(),
        ...extra,
      }) as Bite;

    it('names the author, the city and the age', async () => {
      await render({
        state: 'far',
        bite: farBite({ city: 'Vienna', country: 'Austria' }),
        author: { userId: 'tom', displayName: 'Tom' },
      });

      expect(one('tribe-slot-text')?.textContent).toContain(
        'Tom ate in Vienna 3 days ago',
      );
    });

    it('falls back to the country, then to no place', async () => {
      await render({
        state: 'far',
        bite: farBite({ country: 'Austria' }),
        author: { userId: 'tom', displayName: 'Tom' },
      });
      expect(one('tribe-slot-text')?.textContent).toContain(
        'Tom ate in Austria 3 days ago',
      );

      await render({
        state: 'far',
        bite: farBite({ createdAt: undefined }),
        author: { userId: 'tom' },
      });
      expect(one('tribe-slot-text')?.textContent).toContain(
        'Someone from your tribe ate',
      );
    });
  });

  it('passes the empty state and its people search through', async () => {
    let searched = 0;
    fixture.componentInstance.searchPeople.subscribe(() => (searched += 1));
    await render(
      { state: 'empty' },
      { suggestions: [], suggestionsShowEmpty: true },
    );

    one('follow-suggestions-search')?.click();

    expect(searched).toBe(1);
  });

  it('shows only the follow suggestions when the timeline is empty', async () => {
    await render(
      { state: 'empty' },
      {
        suggestions: [
          { userId: 'ana', displayName: 'Ana', biteCount: 1, reason: 'nearby' },
        ],
      },
    );

    expect(one('tribe-slot')).toBeUndefined();
    expect(all('follow-suggestion')).toHaveLength(1);
    expect(one('follow-suggestions-dismiss')).toBeDefined();
  });
});
