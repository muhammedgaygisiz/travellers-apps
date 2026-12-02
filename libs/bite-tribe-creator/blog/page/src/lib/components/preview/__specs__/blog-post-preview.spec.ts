import { Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Bite, BlogBlock } from 'model';
import { BlogPostPreviewComponent } from '../blog-post-preview';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string, params?: { count?: number }): string {
    return params?.count === undefined ? value : `${value}:${params.count}`;
  }
}

describe(BlogPostPreviewComponent.name, () => {
  let fixture: ComponentFixture<BlogPostPreviewComponent>;

  const render = (blocks: BlogBlock[], bites: Bite[]): HTMLElement => {
    fixture.componentRef.setInput('title', 'Hanoi');
    fixture.componentRef.setInput('authorName', 'Lena');
    fixture.componentRef.setInput('authorPhotoUrl', 'lena.jpg');
    fixture.componentRef.setInput('blocks', blocks);
    fixture.componentRef.setInput('bites', bites);
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({})
      .overrideComponent(BlogPostPreviewComponent, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(BlogPostPreviewComponent);
  });

  it('lays out every block, and counts only the Bites it can show', () => {
    const element = render(
      [
        { id: 'h', type: 'heading', text: 'Day 1' },
        {
          id: 't',
          type: 'text',
          doc: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] },
            ],
          },
        },
        { id: 'b', type: 'bite', biteId: 'b1' },
        { id: 'gone', type: 'bite', biteId: 'missing' },
        { id: 'y', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
        { id: 'r', type: 'biteTrail', biteTrailId: 't1' },
      ],
      [
        {
          id: 'b1',
          name: 'Phở',
          place: 'Gia Truyền',
          imagePath: 'p.jpg',
        } as Bite,
      ],
    );

    expect(element.querySelector('h1')?.textContent).toBe('Hanoi');
    expect(element.querySelector('h2')?.textContent).toBe('Day 1');
    expect(element.querySelector('bt-rich-text-view')?.textContent).toContain(
      'Hi',
    );
    expect(element.querySelectorAll('.bite-card')).toHaveLength(1);
    expect(element.querySelector('.bite-card')?.textContent).toContain('Phở');
    expect(element.querySelector('.video')).not.toBeNull();
    // A trail the preview was not given (deleted since) shows no card.
    expect(element.querySelector('.trail-card')).toBeNull();
    expect(element.querySelector('.meta')?.textContent).toContain(
      'blog-trip-one-bite:1',
    );
    expect(element.querySelector('.avatar')).not.toBeNull();
  });

  it('counts several Bites in the plural', () => {
    const bites = ['a', 'b'].map((id) => ({ id, name: id }) as Bite);
    const element = render(
      bites.map((bite) => ({ id: bite.id, type: 'bite', biteId: bite.id })),
      bites,
    );

    expect(element.querySelector('.meta')?.textContent).toContain(
      'blog-trip-bites:2',
    );
  });

  it('shows a linked BiteTrail as a card with Follow, and skips one that is gone', () => {
    fixture.componentRef.setInput('biteTrails', [
      {
        id: 't1',
        name: 'Hanoi in five bites',
        biteIds: ['a'],
        imagePath: 't.jpg',
      },
    ]);
    const element = render(
      [
        { id: 'r', type: 'biteTrail', biteTrailId: 't1' },
        { id: 'g', type: 'biteTrail', biteTrailId: 'gone' },
      ],
      [],
    );

    const cards = element.querySelectorAll(
      '[data-testid="blog-preview-trail"]',
    );
    expect(cards).toHaveLength(1);
    expect(cards[0].textContent).toContain('Hanoi in five bites');
    expect(cards[0].textContent).toContain('blog-trip-one-bite:1');
    expect(cards[0].textContent).toContain('blog-follow-trail');
  });
});
