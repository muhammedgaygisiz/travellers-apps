import { Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Editor } from '@tiptap/core';
import type { RichTextDoc } from 'model';
import { parseRichText } from 'model';
import { RichTextEditorComponent } from '../rich-text-editor';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

type Internals = {
  editor: Editor;
  run: (command: 'bold' | 'italic' | 'bulletList' | 'orderedList') => void;
  removeLink: () => void;
  linkFormOpen: () => boolean;
  active: () => Record<string, boolean>;
  linkHref: string;
  linkError: () => boolean;
  toggleLinkForm: () => void;
  applyLink: () => void;
};

describe(RichTextEditorComponent.name, () => {
  let fixture: ComponentFixture<RichTextEditorComponent>;
  let internals: Internals;
  const emitted: RichTextDoc[] = [];

  beforeEach(async () => {
    emitted.length = 0;
    TestBed.configureTestingModule({ providers: [provideIonicAngular()] })
      .overrideComponent(RichTextEditorComponent, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(RichTextEditorComponent);
    fixture.componentRef.setInput('doc', {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] },
      ],
    });
    fixture.componentInstance.docChange.subscribe((doc) => emitted.push(doc));
    fixture.detectChanges();
    await fixture.whenStable();
    internals = fixture.componentInstance as unknown as Internals;
  });

  afterEach(() => fixture.destroy());

  it('starts from the given document', () => {
    expect(internals.editor.getJSON()).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] },
      ],
    });
  });

  it('emits documents the model accepts as the creator formats', () => {
    internals.editor.chain().selectAll().toggleBold().toggleItalic().run();
    internals.editor.chain().toggleBulletList().run();

    const last = emitted[emitted.length - 1];
    expect(() => parseRichText(last)).not.toThrow();
    expect(JSON.stringify(last)).toContain('bulletList');
    expect(JSON.stringify(last)).toContain('"bold"');
  });

  it('drops pasted formatting the model does not allow', () => {
    internals.editor.commands.setContent(
      '<h1>Big</h1><p><u>under</u> <span style="color:red">red</span> <img src="https://x/y.png"></p>',
      { emitUpdate: true },
    );

    expect(() => parseRichText(internals.editor.getJSON())).not.toThrow();
    expect(JSON.stringify(internals.editor.getJSON())).not.toMatch(
      /heading|underline|image|textStyle/,
    );
  });

  it('links the selection to an https address only', () => {
    internals.editor.commands.selectAll();
    internals.toggleLinkForm();

    internals.linkHref = 'javascript:alert(1)';
    internals.applyLink();
    expect(internals.linkError()).toBe(true);
    expect(internals.editor.isActive('link')).toBe(false);

    internals.linkHref = 'https://example.com';
    internals.applyLink();
    expect(internals.linkError()).toBe(false);
    expect(JSON.stringify(internals.editor.getJSON())).toContain(
      'https://example.com',
    );
  });

  it('toggles each format from the toolbar and reports what is active', () => {
    internals.editor.commands.selectAll();

    internals.run('bold');
    internals.run('italic');
    expect(internals.active()).toMatchObject({ bold: true, italic: true });

    internals.run('orderedList');
    expect(internals.active()['orderedList']).toBe(true);
    internals.run('bulletList');
    expect(internals.active()['bulletList']).toBe(true);
  });

  it('opens the link form with the current address, and removes a link', () => {
    internals.editor.commands.selectAll();
    internals.toggleLinkForm();
    internals.linkHref = 'https://example.com';
    internals.applyLink();
    internals.editor.commands.selectAll();

    internals.toggleLinkForm();
    expect(internals.linkHref).toBe('https://example.com');
    internals.removeLink();

    expect(internals.linkFormOpen()).toBe(false);
    expect(JSON.stringify(internals.editor.getJSON())).not.toContain('link');

    internals.toggleLinkForm();
    internals.toggleLinkForm();
    expect(internals.linkFormOpen()).toBe(false);
  });
});
