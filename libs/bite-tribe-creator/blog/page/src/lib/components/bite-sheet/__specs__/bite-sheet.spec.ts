import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Bite } from 'model';
import { BiteSheetComponent } from '../bite-sheet';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const at = (day: number, hour: number): number =>
  new Date(2026, 0, day, hour).getTime();

const bite = (
  id: string,
  name: string,
  createdAtTimestamp: number,
  place = 'Somewhere',
): Bite => ({ id, name, place, city: 'Hanoi', createdAtTimestamp }) as Bite;

describe(BiteSheetComponent.name, () => {
  let fixture: ComponentFixture<BiteSheetComponent>;

  const byTestId = (id: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideIonicAngular()] })
      .overrideComponent(BiteSheetComponent, {
        remove: { imports: [TranslocoPipe] },
        add: {
          imports: [MockTranslocoPipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BiteSheetComponent);
    fixture.componentRef.setInput('bites', [
      bite('late', 'Egg coffee', at(3, 9)),
      bite('first', 'Bún chả', at(2, 12), 'Hương Liên'),
      bite('second', 'Phở', at(2, 19)),
    ]);
    fixture.componentRef.setInput('chosenIds', ['first']);
    fixture.detectChanges();
  });

  it('groups the Bites by day, oldest day and Bite first', () => {
    const groups = Array.from(
      fixture.nativeElement.querySelectorAll('ion-item-group'),
    ) as HTMLElement[];

    expect(groups).toHaveLength(2);
    expect(
      byTestId('blog-bite-option').map((row) =>
        row.querySelector('h3')?.textContent?.trim(),
      ),
    ).toEqual(['Bún chả', 'Phở', 'Egg coffee']);
  });

  it('marks a Bite already in the post and offers no Add for it', () => {
    const rows = byTestId('blog-bite-option');

    expect(rows[0].textContent).toContain('blog-bite-in-post');
    expect(rows[0].querySelector('[data-testid="blog-bite-add"]')).toBeNull();
    expect(byTestId('blog-bite-add')).toHaveLength(2);
  });

  it('searches by name or place', () => {
    const search = (term: string): void => {
      (
        fixture.componentInstance as unknown as {
          term: { set: (value: string) => void };
        }
      ).term.set(term);
      fixture.detectChanges();
    };

    search('LIÊN');
    expect(byTestId('blog-bite-option')).toHaveLength(1);

    search('nothing');
    expect(byTestId('blog-bite-sheet-empty')).toHaveLength(1);
  });

  it('asks to add a Bite and keeps the sheet open', () => {
    const added: Bite[] = [];
    let closed = false;
    fixture.componentInstance.addBite.subscribe((value) => added.push(value));
    fixture.componentInstance.closeSheet.subscribe(() => (closed = true));

    byTestId('blog-bite-add')[0].click();

    expect(added.map((value) => value.id)).toEqual(['second']);
    expect(closed).toBe(false);
  });
});
