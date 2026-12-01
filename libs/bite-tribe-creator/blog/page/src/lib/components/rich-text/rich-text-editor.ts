import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonIcon, IonInput } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { Editor, type JSONContent } from '@tiptap/core';
import { Bold } from '@tiptap/extension-bold';
import { Document } from '@tiptap/extension-document';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Italic } from '@tiptap/extension-italic';
import { Link } from '@tiptap/extension-link';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { Placeholder, UndoRedo } from '@tiptap/extensions';
import { addIcons } from 'ionicons';
import { link, list } from 'ionicons/icons';
import { isAllowedBlogLink, RichTextDoc } from 'model';

/** An empty text block: one empty paragraph, as Tiptap starts. */
export const EMPTY_RICH_TEXT: RichTextDoc = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

/**
 * A text block's editor (issue #2394): Tiptap with only the extensions the
 * model's allowlist names (decided 1 December 2026) - bold, italic, `https`
 * links, bullet and numbered lists, and line breaks. Pasted text keeps only
 * those, because Tiptap drops whatever its schema has no node or mark for.
 *
 * The document is checked again by `parseRichText` on every save and on
 * publish, so this is the convenience and those are the guarantee.
 */
@Component({
  selector: 'bt-rich-text-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonButton, IonIcon, IonInput, FormsModule, TranslocoPipe],
  template: `
    <div class="toolbar" role="toolbar">
      <ion-button
        size="small"
        fill="clear"
        data-testid="rich-text-bold"
        [attr.aria-label]="'blog-text-bold' | transloco"
        [class.active]="active().bold"
        (mousedown)="$event.preventDefault()"
        (click)="run('bold')"
        ><b>B</b></ion-button
      >
      <ion-button
        size="small"
        fill="clear"
        data-testid="rich-text-italic"
        [attr.aria-label]="'blog-text-italic' | transloco"
        [class.active]="active().italic"
        (mousedown)="$event.preventDefault()"
        (click)="run('italic')"
        ><i>I</i></ion-button
      >
      <ion-button
        size="small"
        fill="clear"
        data-testid="rich-text-link"
        [attr.aria-label]="'blog-text-link' | transloco"
        [class.active]="active().link"
        (mousedown)="$event.preventDefault()"
        (click)="toggleLinkForm()"
        ><ion-icon name="link" aria-hidden="true"
      /></ion-button>
      <ion-button
        size="small"
        fill="clear"
        data-testid="rich-text-bullet-list"
        [attr.aria-label]="'blog-text-bullet-list' | transloco"
        [class.active]="active().bulletList"
        (mousedown)="$event.preventDefault()"
        (click)="run('bulletList')"
        ><ion-icon name="list" aria-hidden="true"
      /></ion-button>
      <ion-button
        size="small"
        fill="clear"
        data-testid="rich-text-ordered-list"
        [attr.aria-label]="'blog-text-ordered-list' | transloco"
        [class.active]="active().orderedList"
        (mousedown)="$event.preventDefault()"
        (click)="run('orderedList')"
        >1.</ion-button
      >
    </div>
    @if (linkFormOpen()) {
      <div class="link-form">
        <ion-input
          type="url"
          inputmode="url"
          data-testid="rich-text-link-input"
          [placeholder]="'blog-text-link-placeholder' | transloco"
          [(ngModel)]="linkHref"
          (keyup.enter)="applyLink()"
        />
        <ion-button
          size="small"
          data-testid="rich-text-link-apply"
          (click)="applyLink()"
          >{{ 'blog-text-link-apply' | transloco }}</ion-button
        >
        @if (active().link) {
          <ion-button
            size="small"
            fill="clear"
            color="danger"
            data-testid="rich-text-link-remove"
            (click)="removeLink()"
            >{{ 'blog-text-link-remove' | transloco }}</ion-button
          >
        }
      </div>
      @if (linkError()) {
        <p class="link-error" data-testid="rich-text-link-error">
          {{ 'blog-text-link-https-only' | transloco }}
        </p>
      }
    }
    <div #host class="editor" data-testid="rich-text-editor"></div>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 2px;
      border-bottom: 1px solid var(--ion-color-light-shade);
    }
    .toolbar ion-button {
      --padding-start: 0.5rem;
      --padding-end: 0.5rem;
      margin: 0;
    }
    .toolbar ion-button.active {
      --background: var(--ion-color-light);
    }
    .link-form {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .link-error {
      color: var(--ion-color-danger);
      font-size: 0.85rem;
      margin: 0;
    }
    .editor ::ng-deep .ProseMirror {
      min-height: 4rem;
      padding: 0.5rem 0;
      outline: none;
      line-height: 1.6;
    }
    .editor ::ng-deep .ProseMirror p {
      margin: 0 0 0.5rem;
    }
    .editor ::ng-deep .ProseMirror p.is-editor-empty:first-child::before {
      content: attr(data-placeholder);
      color: var(--ion-color-medium);
      float: left;
      height: 0;
      pointer-events: none;
    }
  `,
})
export class RichTextEditorComponent implements OnDestroy {
  doc = input<RichTextDoc>(EMPTY_RICH_TEXT);
  placeholder = input('');

  readonly docChange = output<RichTextDoc>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private editor: Editor | undefined;

  protected readonly active = signal({
    bold: false,
    italic: false,
    link: false,
    bulletList: false,
    orderedList: false,
  });
  protected readonly linkFormOpen = signal(false);
  protected readonly linkError = signal(false);
  protected linkHref = '';

  constructor() {
    addIcons({ link, list });

    afterNextRender(() => {
      this.editor = new Editor({
        element: this.host().nativeElement,
        content: this.doc() as JSONContent,
        extensions: [
          Document,
          Paragraph,
          Text,
          Bold,
          Italic,
          HardBreak,
          BulletList,
          OrderedList,
          ListItem,
          UndoRedo,
          Placeholder.configure({ placeholder: this.placeholder() }),
          Link.configure({
            openOnClick: false,
            autolink: false,
            linkOnPaste: true,
            defaultProtocol: 'https',
            protocols: ['https'],
            isAllowedUri: (url) => isAllowedBlogLink(url),
          }),
        ],
        onUpdate: ({ editor }): void =>
          this.docChange.emit(editor.getJSON() as RichTextDoc),
        onTransaction: ({ editor }): void => this.readActive(editor),
      });
    });
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
  }

  protected run(
    command: 'bold' | 'italic' | 'bulletList' | 'orderedList',
  ): void {
    const chain = this.editor?.chain().focus();

    switch (command) {
      case 'bold':
        chain?.toggleBold().run();
        break;
      case 'italic':
        chain?.toggleItalic().run();
        break;
      case 'bulletList':
        chain?.toggleBulletList().run();
        break;
      case 'orderedList':
        chain?.toggleOrderedList().run();
        break;
    }
  }

  protected toggleLinkForm(): void {
    const open = !this.linkFormOpen();

    this.linkHref = open
      ? ((this.editor?.getAttributes('link')['href'] as string) ?? '')
      : '';
    this.linkError.set(false);
    this.linkFormOpen.set(open);
  }

  /** Links the selection, `https` only, as the model allows. */
  protected applyLink(): void {
    const href = this.linkHref.trim();

    if (!isAllowedBlogLink(href)) {
      this.linkError.set(true);

      return;
    }

    this.editor
      ?.chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href })
      .run();
    this.linkFormOpen.set(false);
    this.linkError.set(false);
  }

  protected removeLink(): void {
    this.editor?.chain().focus().extendMarkRange('link').unsetLink().run();
    this.linkFormOpen.set(false);
  }

  private readActive(editor: Editor): void {
    this.active.set({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      link: editor.isActive('link'),
      bulletList: editor.isActive('bulletList'),
      orderedList: editor.isActive('orderedList'),
    });
  }
}
