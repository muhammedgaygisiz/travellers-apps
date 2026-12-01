import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import type { BiteTrail } from 'model';
import { BiteTrailsComponent } from '../bite-trails';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const trail = (over: Partial<BiteTrail>): BiteTrail =>
  ({
    id: 'trail-1',
    ownerId: 'owner-1',
    name: 'Munich Trail',
    biteIds: [],
    imagePath: '',
    ...over,
  }) as BiteTrail;

/** GitHub issue #2141: the owner sees where a trail's photo stands. */
describe(BiteTrailsComponent.name, () => {
  let fixture: ComponentFixture<BiteTrailsComponent>;

  const byTestId = (id: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  const render = (biteTrails: BiteTrail[]): void => {
    fixture.componentRef.setInput('biteTrails', biteTrails);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        {
          provide: TranslocoService,
          useValue: { translate: (key: string): string => key },
        },
      ],
    })
      .overrideComponent(BiteTrailsComponent, {
        remove: { imports: [PageComponent, TranslocoPipe] },
        add: {
          imports: [MockTranslocoPipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BiteTrailsComponent);
  });

  it('shows nothing of a published photo or a trail without one', () => {
    render([trail({ imageStatus: 'uploaded' }), trail({ id: 'trail-2' })]);

    expect(byTestId('bite-trails-list')?.textContent).toContain('Munich Trail');
    expect(byTestId('bite-trail-photo-pending')).toBeNull();
    expect(byTestId('bite-trail-photo-refused')).toBeNull();
    expect(byTestId('bite-trail-photo-failed')).toBeNull();
  });

  it('says a photo is being checked', () => {
    render([trail({ imageStatus: 'pending' })]);

    expect(byTestId('bite-trail-photo-pending')?.textContent).toContain(
      'bite-trail-photo-checking',
    );
  });

  it('says an upload failed', () => {
    render([trail({ imageStatus: 'failed' })]);

    expect(byTestId('bite-trail-photo-failed')?.textContent).toContain(
      'image-upload-failed',
    );
  });

  it('says why a photo was refused', () => {
    render([
      trail({ imageStatus: 'refused', imageRefusalCategory: 'self_harm' }),
    ]);

    const refused = byTestId('bite-trail-photo-refused')?.textContent;
    expect(refused).toContain('photo-refused');
    expect(refused).toContain('photo-refused-reason-self_harm');
  });

  it('says when there are no trails', () => {
    render([]);

    expect(fixture.nativeElement.textContent).toContain('no-bite-trails-found');
  });

  it('links each trail to its page in the BiteTribe app (issue #2330)', () => {
    render([trail({ id: 'trail-1' }), trail({ id: 'trail 2' })]);

    const links = [
      ...fixture.nativeElement.querySelectorAll(
        '[data-testid="bite-trail-view"]',
      ),
    ].map((link) => (link as { href?: string }).href);

    expect(links).toEqual([
      'https://bitetribe.app/bite-trail/trail-1',
      'https://bitetribe.app/bite-trail/trail%202',
    ]);
  });

  it('opens the trail whose Edit was pressed (issue #2372)', () => {
    const edited: string[] = [];
    fixture.componentInstance.editBiteTrail.subscribe((id) => edited.push(id));
    render([trail({ id: 'trail-1' }), trail({ id: 'trail-2' })]);

    fixture.nativeElement
      .querySelectorAll('[data-testid="bite-trail-edit"]')[1]
      .click();

    expect(edited).toEqual(['trail-2']);
  });

  describe('deleting a trail (issue #2373)', () => {
    const alert = (): HTMLElement & { isOpen: boolean } =>
      byTestId('bite-trail-delete-alert') as HTMLElement & { isOpen: boolean };

    const dismissAlert = (role: string): void => {
      alert().dispatchEvent(
        new CustomEvent('didDismiss', { detail: { role } }),
      );
      fixture.detectChanges();
    };

    let deleted: string[];

    beforeEach(() => {
      deleted = [];
      fixture.componentInstance.deleteBiteTrail.subscribe((id) =>
        deleted.push(id),
      );
      render([trail({ id: 'trail-1' }), trail({ id: 'trail-2' })]);
    });

    it('offers Delete on every trail', () => {
      expect(
        fixture.nativeElement.querySelectorAll(
          '[data-testid="bite-trail-delete"]',
        ),
      ).toHaveLength(2);
    });

    it('asks before deleting, and deletes the trail confirmed', () => {
      expect(alert().isOpen).toBe(false);

      fixture.nativeElement
        .querySelectorAll('[data-testid="bite-trail-delete"]')[1]
        .click();
      fixture.detectChanges();

      expect(alert().isOpen).toBe(true);
      expect(deleted).toEqual([]);

      dismissAlert('delete');

      expect(deleted).toEqual(['trail-2']);
      expect(alert().isOpen).toBe(false);
    });

    it('deletes nothing when the creator cancels', () => {
      byTestId('bite-trail-delete')?.click();
      fixture.detectChanges();

      dismissAlert('cancel');

      expect(deleted).toEqual([]);
      expect(alert().isOpen).toBe(false);
    });
  });

  it('opens the Blog section from the switch, and only from its Blog side', () => {
    render([]);
    let opened = 0;
    fixture.componentInstance.blogClick.subscribe(() => opened++);
    const onSection = (
      fixture.componentInstance as unknown as {
        onSection: (value: unknown) => void;
      }
    ).onSection.bind(fixture.componentInstance);

    onSection('bite-trails');
    onSection('blog');

    expect(opened).toBe(1);
  });
});
