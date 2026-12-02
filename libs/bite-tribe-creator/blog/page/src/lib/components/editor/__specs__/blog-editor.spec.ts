import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import type { Bite, BlogBlock, BlogPost } from 'model';
import { BlogPostEdit } from 'bite-tribe-creator/blog-data-access';
import { BiteSheetComponent } from '../../bite-sheet/bite-sheet';
import { BlogPostPreviewComponent } from '../../preview/blog-post-preview';
import { TrailSheetComponent } from '../../trail-sheet/trail-sheet';
import { VideoSheetComponent } from '../../video-sheet/video-sheet';
import { RichTextEditorComponent } from '../../rich-text/rich-text-editor';
import { BlogEditorComponent, cleanEdit, newBlockId } from '../blog-editor';

jest.mock('bite-tribe-creator/blog-data-access', () => ({}));

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const textBlock = (id: string, text: string): BlogBlock => ({
  id,
  type: 'text',
  doc: {
    type: 'doc',
    content: text
      ? [{ type: 'paragraph', content: [{ type: 'text', text }] }]
      : [{ type: 'paragraph' }],
  },
});

const post = (over: Partial<BlogPost> = {}): BlogPost => ({
  id: 'post-1',
  ownerId: 'me',
  tripId: 'trip-1',
  title: 'Hanoi street food',
  blocks: [
    { id: 'h1', type: 'heading', text: 'Day 1' },
    { id: 'b1', type: 'bite', biteId: 'bite-1' },
  ],
  updatedAtTimestamp: 1,
  ...over,
});

const bite = (id: string, name: string): Bite =>
  ({ id, name, place: 'Hương Liên', imagePath: `${id}.jpg` }) as Bite;

describe('cleanEdit', () => {
  it('drops empty headings and text blocks, and trims the title', () => {
    expect(
      cleanEdit('  Hanoi  ', [
        { id: 'h1', type: 'heading', text: '  ' },
        textBlock('t1', ''),
        textBlock('t2', 'Plastic stools'),
        { id: 'b1', type: 'bite', biteId: 'bite-1' },
      ]),
    ).toEqual({
      title: 'Hanoi',
      blocks: [
        textBlock('t2', 'Plastic stools'),
        { id: 'b1', type: 'bite', biteId: 'bite-1' },
      ],
    });
  });

  it('refuses an empty title with the model check', () => {
    expect(() => cleanEdit(' ', [])).toThrow('title');
  });
});

describe('newBlockId', () => {
  it('makes distinct ids within the model limit', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newBlockId()));

    expect(ids.size).toBe(50);
    expect([...ids].every((id) => id.length <= 40)).toBe(true);
  });
});

describe(BlogEditorComponent.name, () => {
  let fixture: ComponentFixture<BlogEditorComponent>;
  let component: BlogEditorComponent;

  const byTestId = (id: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

  const blockIds = (): string[] =>
    (component as unknown as { blocks: () => BlogBlock[] })
      .blocks()
      .map((block) => block.id);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideIonicAngular()],
    })
      .overrideComponent(BlogEditorComponent, {
        remove: {
          imports: [
            PageComponent,
            TranslocoPipe,
            RichTextEditorComponent,
            BiteSheetComponent,
            BlogPostPreviewComponent,
            VideoSheetComponent,
            TrailSheetComponent,
          ],
        },
        add: {
          imports: [MockTranslocoPipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BlogEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('post', post());
    fixture.componentRef.setInput('tripTitle', 'Southeast Asia');
    fixture.componentRef.setInput('tripBites', [
      bite('bite-1', 'Bún chả'),
      bite('bite-2', 'Phở'),
    ]);
    fixture.detectChanges();
  });

  it('lists the blocks in order, a Bite with its name and place', () => {
    const rows = byTestId('blog-block');

    expect(rows.map((row) => row.getAttribute('data-type'))).toEqual([
      'heading',
      'bite',
    ]);
    expect(rows[1].textContent).toContain('Bún chả');
    expect(rows[1].textContent).toContain('Hương Liên');
  });

  it('shows the address the title would make until the post has one', () => {
    expect(byTestId('blog-address')[0].textContent).toContain(
      '/blog/hanoi-street-food',
    );

    fixture.componentRef.setInput('post', post({ slug: 'kept-slug' }));
    fixture.detectChanges();

    expect(byTestId('blog-address')[0].textContent).toContain(
      '/blog/kept-slug',
    );
  });

  it('adds blocks at the end, moves and removes them', () => {
    byTestId('blog-add-heading')[0].click();
    byTestId('blog-add-text')[0].click();
    fixture.detectChanges();

    expect(blockIds().slice(0, 2)).toEqual(['h1', 'b1']);
    expect(blockIds()).toHaveLength(4);

    byTestId('blog-block-up')[1].click();
    fixture.detectChanges();
    expect(blockIds().slice(0, 2)).toEqual(['b1', 'h1']);

    byTestId('blog-block-remove')[0].click();
    fixture.detectChanges();
    expect(blockIds()[0]).toBe('h1');
    expect(blockIds()).toHaveLength(3);
  });

  it('cannot move the first block up or the last one down', () => {
    const up = byTestId('blog-block-up') as HTMLIonButtonElement[];
    const down = byTestId('blog-block-down') as HTMLIonButtonElement[];

    expect(up.map((button) => button.disabled)).toEqual([true, false]);
    expect(down.map((button) => button.disabled)).toEqual([false, true]);
  });

  it('saves a cleaned edit', () => {
    const saved: BlogPostEdit[] = [];
    component.save.subscribe((edit) => saved.push(edit));

    byTestId('blog-add-heading')[0].click();
    byTestId('blog-save')[0].click();

    expect(saved).toEqual([
      {
        title: 'Hanoi street food',
        blocks: [
          { id: 'h1', type: 'heading', text: 'Day 1' },
          { id: 'b1', type: 'bite', biteId: 'bite-1' },
        ],
      },
    ]);
  });

  it('refuses to save or publish what the model refuses, and says why', () => {
    const emitted: unknown[] = [];
    component.save.subscribe((edit) => emitted.push(edit));
    component.publish.subscribe((edit) => emitted.push(edit));
    fixture.componentRef.setInput('post', post({ title: '' }));
    fixture.detectChanges();

    byTestId('blog-save')[0].click();
    byTestId('blog-publish')[0].click();
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(byTestId('blog-editor-error')[0].textContent).toContain('title');
  });

  it('offers Unpublish only for a live post, and marks unsaved changes', () => {
    expect(byTestId('blog-unpublish')).toHaveLength(0);
    expect(byTestId('blog-editor-status')[0].textContent).toContain('draft');

    fixture.componentRef.setInput(
      'post',
      post({
        slug: 's',
        publishedAtTimestamp: 2,
        publishedVersionTimestamp: 1,
      }),
    );
    fixture.detectChanges();

    expect(byTestId('blog-unpublish')).toHaveLength(1);
    expect(byTestId('blog-editor-status')[0].textContent).toContain(
      'published',
    );

    byTestId('blog-add-heading')[0].click();
    fixture.detectChanges();

    expect(byTestId('blog-editor-status')[0].textContent).toContain('changed');
  });

  it('adds a Bite once', () => {
    const add = (
      component as unknown as { addBite: (bite: Bite) => void }
    ).addBite.bind(component);

    add(bite('bite-2', 'Phở'));
    add(bite('bite-2', 'Phở'));
    add(bite('bite-1', 'Bún chả'));

    expect(blockIds()).toHaveLength(3);
  });

  it('says when a Bite is no longer part of the trip', () => {
    fixture.componentRef.setInput('tripBites', []);
    fixture.detectChanges();

    expect(byTestId('blog-bite-outside-trip')).toHaveLength(1);
  });

  it('edits headings and text in place, and publishes the cleaned edit', () => {
    const internals = component as unknown as {
      setHeading: (i: number, text: string) => void;
      setText: (i: number, doc: unknown) => void;
      addText: () => void;
    };
    const published: BlogPostEdit[] = [];
    component.publish.subscribe((edit) => published.push(edit));

    internals.setHeading(0, 'Day one');
    internals.setHeading(1, 'ignored on a Bite');
    internals.addText();
    const stools = textBlock('x', 'Stools');
    internals.setText(2, stools.type === 'text' ? stools.doc : undefined);
    internals.setText(0, { type: 'doc', content: [] });
    byTestId('blog-publish')[0].click();

    expect(published).toHaveLength(1);
    expect(published[0].blocks.map((block) => block.type)).toEqual([
      'heading',
      'bite',
      'text',
    ]);
    expect(published[0].blocks[0]).toMatchObject({ text: 'Day one' });
  });

  it('ignores a move past either end', () => {
    const move = (
      component as unknown as { move: (i: number, offset: -1 | 1) => void }
    ).move.bind(component);

    move(0, -1);
    move(1, 1);

    expect(blockIds()).toEqual(['h1', 'b1']);
  });

  it('stops adding blocks once the post is full', () => {
    const many = Array.from({ length: 100 }, (_, i) => ({
      id: `h${i}`,
      type: 'heading' as const,
      text: 'x',
    }));
    fixture.componentRef.setInput('post', post({ blocks: many }));
    fixture.detectChanges();

    (component as unknown as { addHeading: () => void }).addHeading();

    expect(blockIds()).toHaveLength(100);
    expect(byTestId('blog-add-bar')).toHaveLength(0);
  });

  it('opens the Bite sheet and the preview', () => {
    const internals = component as unknown as {
      biteSheetOpen: () => boolean;
      previewOpen: () => boolean;
    };

    byTestId('blog-add-bite')[0].click();
    byTestId('blog-preview')[0].click();

    expect(internals.biteSheetOpen()).toBe(true);
    expect(internals.previewOpen()).toBe(true);
  });

  it('adds a pasted video at the end and shows its thumbnail', () => {
    fixture.componentRef.setInput(
      'videoThumbnail',
      (id: string) => `thumb-${id}.jpg`,
    );
    const internals = component as unknown as {
      videoSheetOpen: () => boolean;
      addVideo: (videoId: string) => void;
    };

    byTestId('blog-add-video')[0].click();
    expect(internals.videoSheetOpen()).toBe(true);

    internals.addVideo('dQw4w9WgXcQ');
    fixture.detectChanges();

    expect(internals.videoSheetOpen()).toBe(false);
    const row = byTestId('blog-video-block')[0];
    expect(row.querySelector('img')?.getAttribute('src')).toBe(
      'thumb-dQw4w9WgXcQ.jpg',
    );
    const saved: BlogPostEdit[] = [];
    component.save.subscribe((edit) => saved.push(edit));
    byTestId('blog-save')[0].click();
    expect(saved[0].blocks[2]).toMatchObject({
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    });
  });

  it('links a BiteTrail once, at the end, and names a trail that is gone', () => {
    fixture.componentRef.setInput('biteTrails', [
      { id: 'trail-1', name: 'Hanoi in five bites', biteIds: ['a', 'b'] },
    ]);
    const internals = component as unknown as {
      trailSheetOpen: () => boolean;
      addTrail: (id: string) => void;
    };

    byTestId('blog-add-trail')[0].click();
    expect(internals.trailSheetOpen()).toBe(true);

    internals.addTrail('trail-1');
    internals.addTrail('trail-1');
    internals.addTrail('deleted-trail');
    fixture.detectChanges();

    expect(internals.trailSheetOpen()).toBe(false);
    expect(blockIds()).toHaveLength(4);
    expect(byTestId('blog-trail-block')[0].textContent).toContain(
      'Hanoi in five bites',
    );
    expect(byTestId('blog-trail-gone')).toHaveLength(1);
  });
});
