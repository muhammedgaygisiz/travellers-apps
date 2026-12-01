import { inject, Injectable, signal } from '@angular/core';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { ToastService } from 'toast';
import { linkOrigin } from 'utils';
import {
  AdminBlogPost,
  BlogPostsDataAccessService,
} from 'bite-tribe-admin/blog-posts-data-access';

/**
 * Runs the Admin App's Blog posts page (issue #2398): the live posts, and
 * taking one offline.
 */
@Injectable({ providedIn: 'root' })
export class BlogPostsService {
  private readonly dataAccess = inject(BlogPostsDataAccessService);
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly toastService = inject(ToastService);
  private readonly origin = linkOrigin();

  readonly posts = signal<AdminBlogPost[]>([]);
  readonly loading = signal(false);
  /** Said rather than shown as an empty list, which would read as "none live". */
  readonly loadFailed = signal(false);
  /** The post being taken offline, so its button cannot be pressed twice. */
  readonly unpublishing = signal<string | undefined>(undefined);

  /** A post's public page, on QA the QA site. */
  readonly pageUrl = (slug: string): string =>
    `${this.origin}/blog/${encodeURIComponent(slug)}`;

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadFailed.set(false);

    try {
      this.posts.set(await this.dataAccess.listPublished());
    } catch (error) {
      console.error('Failed to load the blog posts:', error);
      this.posts.set([]);
      this.loadFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async unpublish(post: AdminBlogPost): Promise<void> {
    if (this.unpublishing()) {
      return;
    }

    this.unpublishing.set(post.postId);

    try {
      await this.dataAccess.unpublish(post.postId);
      // Gone from the list either way: an answer of "not live" means somebody
      // took it down first, and the list only shows live posts.
      this.posts.update((posts) =>
        posts.filter((other) => other.postId !== post.postId),
      );
      await this.toastService.present({
        messageKey: 'admin-blog-unpublished',
        outcome: 'success',
      });
    } catch (error) {
      console.error('Failed to unpublish the blog post:', error);
      await this.toastService.present({
        messageKey: 'admin-blog-unpublish-failed',
        outcome: 'failure',
      });
    } finally {
      this.unpublishing.set(undefined);
    }
  }

  logout(): void {
    this.storeService.logout();
  }
}
