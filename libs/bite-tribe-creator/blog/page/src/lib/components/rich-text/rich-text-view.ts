import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  RichTextBlockNode,
  RichTextDoc,
  RichTextInline,
  RichTextMark,
} from 'model';

/**
 * A text block shown as the reader sees it, for the editor's preview (issue
 * #2394). Built node by node from the allowlisted JSON with Angular's own
 * bindings, never from an HTML string, so nothing in a post can become markup.
 * Links open in a new tab with `rel="nofollow ugc noopener"`, as the public
 * page will (issue #2397).
 */
@Component({
  selector: 'bt-rich-text-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #blocks let-nodes>
      @for (node of nodes; track $index) {
        @switch (node.type) {
          @case ('paragraph') {
            <p>
              <ng-container
                *ngTemplateOutlet="
                  inlines;
                  context: { $implicit: inlineOf(node) }
                "
              />
            </p>
          }
          @case ('bulletList') {
            <ul>
              @for (item of node.content; track $index) {
                <li>
                  <ng-container
                    *ngTemplateOutlet="
                      blocks;
                      context: { $implicit: item.content }
                    "
                  />
                </li>
              }
            </ul>
          }
          @case ('orderedList') {
            <ol [attr.start]="node.attrs?.start ?? null">
              @for (item of node.content; track $index) {
                <li>
                  <ng-container
                    *ngTemplateOutlet="
                      blocks;
                      context: { $implicit: item.content }
                    "
                  />
                </li>
              }
            </ol>
          }
        }
      }
    </ng-template>

    <ng-template #inlines let-nodes>
      @for (node of nodes; track $index) {
        @if (node.type === 'hardBreak') {
          <br />
        } @else if (hrefOf(node.marks); as href) {
          <a [href]="href" target="_blank" rel="nofollow ugc noopener"
            ><ng-container
              *ngTemplateOutlet="styled; context: { $implicit: node }"
          /></a>
        } @else {
          <ng-container
            *ngTemplateOutlet="styled; context: { $implicit: node }"
          />
        }
      }
    </ng-template>

    <ng-template #styled let-node>
      @if (has(node.marks, 'bold') && has(node.marks, 'italic')) {
        <strong
          ><em>{{ node.text }}</em></strong
        >
      } @else if (has(node.marks, 'bold')) {
        <strong>{{ node.text }}</strong>
      } @else if (has(node.marks, 'italic')) {
        <em>{{ node.text }}</em>
      } @else {
        {{ node.text }}
      }
    </ng-template>

    <ng-container
      *ngTemplateOutlet="blocks; context: { $implicit: doc().content }"
    />
  `,
  styles: `
    :host {
      display: block;
      line-height: 1.7;
    }
    p {
      margin: 0 0 0.75rem;
    }
  `,
})
export class RichTextViewComponent {
  doc = input.required<RichTextDoc>();

  protected inlineOf(node: RichTextBlockNode): RichTextInline[] {
    return node.type === 'paragraph' ? (node.content ?? []) : [];
  }

  protected has(marks: RichTextMark[] | undefined, type: string): boolean {
    return !!marks?.some((mark) => mark.type === type);
  }

  protected hrefOf(marks: RichTextMark[] | undefined): string | undefined {
    const linkMark = marks?.find((mark) => mark.type === 'link');

    return linkMark?.type === 'link' ? linkMark.attrs.href : undefined;
  }
}
