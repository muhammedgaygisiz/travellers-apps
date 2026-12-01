import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { BlogPostRow } from '../../../blog-types';
import { BlogPostsComponent } from '../blog-posts';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const row = (over: Partial<BlogPostRow>): BlogPostRow => ({
  id: 'p1',
  title: 'Hanoi street food',
  tripTitle: 'Southeast Asia',
  status: 'draft',
  live: false,
  ...over,
});

describe(BlogPostsComponent.name, () => {
  let fixture: ComponentFixture<BlogPostsComponent>;

  const byTestId = (id: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        {
          provide: TranslocoService,
          useValue: { translate: (k: string): string => k },
        },
      ],
    })
      .overrideComponent(BlogPostsComponent, {
        remove: { imports: [PageComponent, TranslocoPipe] },
        add: {
          imports: [MockTranslocoPipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BlogPostsComponent);
  });

  it('labels each post with where it stands, and offers View only when live', () => {
    fixture.componentRef.setInput('posts', [
      row({ id: 'live', status: 'published', live: true, slug: 'hanoi' }),
      row({ id: 'changed', status: 'changed', live: true, slug: 'bkk' }),
      row({ id: 'draft', status: 'draft', slug: 'was-live' }),
      row({ id: 'down', status: 'takenDown', slug: 'taken-down' }),
    ]);
    fixture.componentRef.setInput(
      'pageUrl',
      (slug: string) => `https://x/blog/${slug}`,
    );
    fixture.detectChanges();

    expect(
      byTestId('blog-post-status').map((badge) => badge.textContent?.trim()),
    ).toEqual([
      'blog-post-status-published',
      'blog-post-status-changed',
      'blog-post-status-draft',
      'blog-post-status-takenDown',
    ]);
    expect(
      byTestId('blog-post-view').map(
        (link) => (link as HTMLIonButtonElement).href,
      ),
    ).toEqual(['https://x/blog/hanoi', 'https://x/blog/bkk']);
  });

  it('invites a first post while there is none', () => {
    fixture.detectChanges();

    expect(byTestId('blog-posts-empty')).toHaveLength(1);
  });

  it('asks before deleting, and deletes only on confirm', () => {
    fixture.componentRef.setInput('posts', [row({})]);
    fixture.detectChanges();
    const deleted: string[] = [];
    const component = fixture.componentInstance as unknown as {
      deletePost: { subscribe: (fn: (id: string) => void) => void };
      onDeleteDismiss: (event: unknown) => void;
    };
    component.deletePost.subscribe((id) => deleted.push(id));

    byTestId('blog-post-delete')[0].click();
    component.onDeleteDismiss({ detail: { role: 'cancel' } });
    byTestId('blog-post-delete')[0].click();
    component.onDeleteDismiss({ detail: { role: 'delete' } });

    expect(deleted).toEqual(['p1']);
  });

  it('switches to the BiteTrails section', () => {
    fixture.detectChanges();
    const sections: string[] = [];
    fixture.componentInstance.sectionChange.subscribe((s) => sections.push(s));

    (
      fixture.componentInstance as unknown as {
        onSection: (v: unknown) => void;
      }
    ).onSection('bite-trails');
    (
      fixture.componentInstance as unknown as {
        onSection: (v: unknown) => void;
      }
    ).onSection('blog');

    expect(sections).toEqual(['bite-trails']);
  });
});
