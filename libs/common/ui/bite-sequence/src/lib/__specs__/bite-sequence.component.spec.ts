import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef, Pipe, PipeTransform } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BiteSequenceCandidate,
  BiteSequenceComponent,
  BiteSequenceMove,
} from '../bite-sequence.component';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const entries = [
  { biteId: 'b1', name: 'Nigiri', place: 'Sushi Ya', imageUrl: 'n.jpg' },
  { biteId: 'b2', name: 'Maki', place: 'Kuchi' },
  { biteId: 'b3', name: 'Chirashi', place: 'Cocolo' },
];

const candidate = (
  over: Partial<BiteSequenceCandidate> = {},
): BiteSequenceCandidate => ({
  id: 'b4',
  name: 'Temaki',
  place: 'Kuchi',
  imagePath: 't.jpg',
  ...over,
});

describe(BiteSequenceComponent.name, () => {
  let fixture: ComponentFixture<BiteSequenceComponent>;
  let component: BiteSequenceComponent;
  let ref: ComponentRef<BiteSequenceComponent>;

  const setInputs = (inputs: Record<string, unknown>): void => {
    Object.entries(inputs).forEach(([key, value]) => ref.setInput(key, value));
    fixture.detectChanges();
  };

  const all = (testId: string): HTMLElement[] =>
    Array.from(
      fixture.nativeElement.querySelectorAll(`[data-testid="${testId}"]`),
    );

  const one = (testId: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideIonicAngular()] })
      .overrideComponent(BiteSequenceComponent, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BiteSequenceComponent);
    component = fixture.componentInstance;
    ref = fixture.componentRef;
    fixture.detectChanges();
  });

  it('numbers the chosen Bites in order, with their place', () => {
    setInputs({ entries });

    expect(all('bite-sequence-entry').map((row) => row.textContent)).toEqual([
      expect.stringContaining('1. Nigiri'),
      expect.stringContaining('2. Maki'),
      expect.stringContaining('3. Chirashi'),
    ]);
    expect(all('bite-sequence-entry')[0].textContent).toContain('Sushi Ya');
  });

  it('cannot move the first Bite up or the last one down', () => {
    setInputs({ entries });

    const up = all('bite-sequence-move-up').map(
      (button) => (button as HTMLIonButtonElement).disabled,
    );
    const down = all('bite-sequence-move-down').map(
      (button) => (button as HTMLIonButtonElement).disabled,
    );

    expect(up).toEqual([true, false, false]);
    expect(down).toEqual([false, false, true]);
  });

  it('asks to move and to remove a chosen Bite', () => {
    setInputs({ entries });
    const moves: BiteSequenceMove[] = [];
    const removed: string[] = [];
    component.moveBite.subscribe((move) => moves.push(move));
    component.removeBite.subscribe((id) => removed.push(id));

    all('bite-sequence-move-down')[0].click();
    all('bite-sequence-move-up')[2].click();
    all('bite-sequence-remove')[1].click();

    expect(moves).toEqual([
      { biteId: 'b1', offset: 1 },
      { biteId: 'b3', offset: -1 },
    ]);
    expect(removed).toEqual(['b2']);
  });

  it('says so while nothing is chosen, when the host gives the words', () => {
    expect(one('bite-sequence-empty')).toBeNull();

    setInputs({ emptyText: 'No Bites yet.' });

    expect(one('bite-sequence-empty')?.textContent).toContain('No Bites yet.');
  });

  it('cannot add a chosen Bite, nor one without a photo when photos are required', () => {
    setInputs({
      entries,
      results: [
        candidate({ id: 'b1' }),
        candidate({ id: 'b5', imagePath: undefined }),
        candidate(),
      ],
    });
    const disabled = (): boolean[] =>
      all('bite-sequence-add').map(
        (button) => (button as HTMLIonButtonElement).disabled,
      );

    expect(disabled()).toEqual([true, false, false]);

    setInputs({ requirePhoto: true });

    expect(disabled()).toEqual([true, true, false]);
  });

  it('asks to add a found Bite as it was found', () => {
    const found = candidate();
    setInputs({ results: [found] });
    const added: BiteSequenceCandidate[] = [];
    component.addBite.subscribe((bite) => added.push(bite));

    one('bite-sequence-add')?.click();

    expect(added).toEqual([found]);
  });

  it('submits the search only once the term is long enough', () => {
    setInputs({ minSearchLength: 3 });
    const submitted: string[] = [];
    const typed: string[] = [];
    component.searchSubmit.subscribe((term) => submitted.push(term));
    component.termChange.subscribe((term) => typed.push(term));

    component.onTermChange('ma');
    component.onSearch();
    component.onTermChange('  maki ');
    component.onSearch();

    expect(submitted).toEqual(['maki']);
    expect(typed).toEqual([]);
    expect(one('bite-sequence-search-submit')).not.toBeNull();
  });

  it('searches as it is typed when live, with no Search button', () => {
    setInputs({ live: true });
    const submitted: string[] = [];
    const typed: string[] = [];
    component.searchSubmit.subscribe((term) => submitted.push(term));
    component.termChange.subscribe((term) => typed.push(term));

    component.onTermChange('p');
    component.onTermChange('pa');
    component.onSearch();

    expect(typed).toEqual(['p', 'pa']);
    expect(submitted).toEqual([]);
    expect(one('bite-sequence-search-submit')).toBeNull();
  });

  it('offers no search once it is full', () => {
    setInputs({ full: true, results: [candidate()] });

    expect(one('bite-sequence-search')).toBeNull();
    expect(one('bite-sequence-results')).toBeNull();
  });
});
