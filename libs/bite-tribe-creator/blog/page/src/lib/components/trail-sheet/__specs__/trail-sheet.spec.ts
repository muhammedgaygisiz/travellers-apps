import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import type { BiteTrail } from 'model';
import { TrailSheetComponent } from '../trail-sheet';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const trail = (id: string, name: string, biteIds: string[]): BiteTrail =>
  ({ id, name, biteIds, ownerId: 'me' }) as BiteTrail;

describe(TrailSheetComponent.name, () => {
  let fixture: ComponentFixture<TrailSheetComponent>;

  const byTestId = (id: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideIonicAngular()] })
      .overrideComponent(TrailSheetComponent, {
        remove: { imports: [TranslocoPipe] },
        add: {
          imports: [MockTranslocoPipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TrailSheetComponent);
  });

  it('lists trails from the trip first, marked, then the rest by name', () => {
    fixture.componentRef.setInput('biteTrails', [
      trail('zurich', 'Zurich', ['z1']),
      trail('berlin', 'Berlin', ['x']),
      trail('hanoi', 'Hanoi in five bites', ['b1', 'b2']),
      trail('empty', 'Empty', undefined as never),
    ]);
    fixture.componentRef.setInput('tripBiteIds', ['b2']);
    fixture.componentRef.setInput('linkedIds', ['berlin']);
    fixture.detectChanges();

    const rows = byTestId('blog-trail-option');
    expect(rows.map((row) => row.querySelector('h3')?.textContent)).toEqual([
      'Hanoi in five bites',
      'Berlin',
      'Empty',
      'Zurich',
    ]);
    expect(
      rows[0].querySelector('[data-testid="blog-trail-from-trip"]'),
    ).not.toBeNull();
    expect(byTestId('blog-trail-from-trip')).toHaveLength(1);
    expect(rows[1].querySelector('[data-testid="blog-trail-add"]')).toBeNull();
  });

  it('asks to link a trail', () => {
    fixture.componentRef.setInput('biteTrails', [trail('t', 'T', ['b'])]);
    fixture.detectChanges();
    const added: string[] = [];
    fixture.componentInstance.addTrail.subscribe((id) => added.push(id));

    byTestId('blog-trail-add')[0].click();

    expect(added).toEqual(['t']);
  });

  it('says when the creator has no BiteTrail yet', () => {
    fixture.detectChanges();

    expect(byTestId('blog-trail-sheet-empty')).toHaveLength(1);
  });
});
