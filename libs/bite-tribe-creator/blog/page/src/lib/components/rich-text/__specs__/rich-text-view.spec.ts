import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { RichTextDoc } from 'model';
import { RichTextViewComponent } from '../rich-text-view';

describe(RichTextViewComponent.name, () => {
  let fixture: ComponentFixture<RichTextViewComponent>;

  const render = (doc: RichTextDoc): HTMLElement => {
    fixture = TestBed.createComponent(RichTextViewComponent);
    fixture.componentRef.setInput('doc', doc);
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  };

  it('renders formatting, links and lists from the JSON', () => {
    const element = render({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Eat ' },
            {
              type: 'text',
              text: 'here',
              marks: [{ type: 'bold' }, { type: 'italic' }],
            },
            { type: 'hardBreak' },
            {
              type: 'text',
              text: 'menu',
              marks: [
                { type: 'link', attrs: { href: 'https://example.com/menu' } },
              ],
            },
          ],
        },
        {
          type: 'orderedList',
          attrs: { start: 3 },
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Phở' }] },
              ],
            },
          ],
        },
      ],
    });

    expect(element.querySelector('strong em')?.textContent).toBe('here');
    expect(element.querySelector('br')).not.toBeNull();
    const link = element.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com/menu');
    expect(link?.getAttribute('rel')).toBe('nofollow ugc noopener');
    expect(element.querySelector('ol')?.getAttribute('start')).toBe('3');
    expect(element.querySelector('ol li')?.textContent?.trim()).toBe('Phở');
  });

  it('shows markup in text as text', () => {
    const element = render({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '<script>x</script>' }],
        },
      ],
    });

    expect(element.querySelector('script')).toBeNull();
    expect(element.textContent).toContain('<script>x</script>');
  });
});
