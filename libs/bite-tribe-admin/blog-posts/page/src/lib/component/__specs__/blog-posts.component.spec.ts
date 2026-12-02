import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import {
  AlertButton,
  AlertController,
  provideIonicAngular,
} from '@ionic/angular/standalone';
import { provideRouter } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { AdminBlogPost } from 'bite-tribe-admin/blog-posts-data-access';
import { BlogPostsComponent } from '../blog-posts.component';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  config: { reRenderOnLangChange: jest.fn() },
  langChanges$: of(),
};

const post = (over: Partial<AdminBlogPost> = {}): AdminBlogPost => ({
  postId: 'p1',
  slug: 'hanoi',
  title: 'Hanoi street food',
  authorName: 'Lena',
  ownerId: 'lena',
  publishedAtTimestamp: Date.parse('2026-11-30T12:00:00Z'),
  ...over,
});

describe(BlogPostsComponent.name, () => {
  let fixture: ComponentFixture<BlogPostsComponent>;
  let alertController: AlertController;

  const setInputs = (inputs: Record<string, unknown>): void => {
    Object.entries(inputs).forEach(([key, value]) =>
      fixture.componentRef.setInput(key, value),
    );
    fixture.detectChanges();
  };

  const all = (testId: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(`[data-testid="${testId}"]`),
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    })
      .overrideComponent(BlogPostsComponent, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BlogPostsComponent);
    alertController = TestBed.inject(AlertController);
    fixture.detectChanges();
  });

  it('lists each post with its creator, date and public page', () => {
    setInputs({
      posts: [post(), post({ postId: 'p2', slug: 'napoli', title: 'Napoli' })],
      pageUrl: (slug: string) => `https://x/blog/${slug}`,
    });

    expect(
      all('admin-blog-post-title').map((title) => title.textContent?.trim()),
    ).toEqual(['Hanoi street food', 'Napoli']);
    expect(all('admin-blog-post')[0].textContent).toContain('Lena');
    expect(all('admin-blog-post')[0].textContent).toContain('2026');
    expect(
      all('admin-blog-view').map((link) => (link as HTMLIonButtonElement).href),
    ).toEqual(['https://x/blog/hanoi', 'https://x/blog/napoli']);
  });

  it('says when nothing is live, and when the list failed to load', () => {
    expect(all('admin-blog-empty')).toHaveLength(1);

    setInputs({ loadFailed: true });
    expect(all('admin-blog-load-failed')).toHaveLength(1);
    expect(all('admin-blog-list')).toHaveLength(0);

    const reload = jest.fn();
    fixture.componentInstance.reload.subscribe(reload);
    all('admin-blog-reload')[0].click();
    expect(reload).toHaveBeenCalled();
  });

  it('holds every Unpublish while one post goes offline', () => {
    setInputs({
      posts: [post(), post({ postId: 'p2' })],
      unpublishing: 'p2',
    });

    expect(
      all('admin-blog-unpublish').map(
        (button) => (button as HTMLIonButtonElement).disabled,
      ),
    ).toEqual([true, true]);
  });

  it('unpublishes only once the confirmation naming the post is accepted', async () => {
    let options: Parameters<AlertController['create']>[0];
    const alert = document.createElement('ion-alert');
    jest.spyOn(alert, 'present').mockResolvedValue();
    jest.spyOn(alertController, 'create').mockImplementation((given) => {
      options = given;
      return Promise.resolve(alert);
    });
    const unpublish = jest.fn();
    fixture.componentInstance.unpublish.subscribe(unpublish);
    setInputs({ posts: [post()] });

    all('admin-blog-unpublish')[0].click();
    await fixture.whenStable();

    expect(options?.subHeader).toBe('Hanoi street food');
    expect(options?.message).toBe('admin-blog-unpublish-confirm-message');
    expect(unpublish).not.toHaveBeenCalled();
    const confirm = (options?.buttons ?? [])
      .filter((button): button is AlertButton => typeof button !== 'string')
      .find((button) => button.role === 'destructive');
    (confirm?.handler as () => void)();
    expect(unpublish).toHaveBeenCalledWith(post());
  });
});
