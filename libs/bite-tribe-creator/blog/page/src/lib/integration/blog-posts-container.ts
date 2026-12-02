import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BlogPostsComponent } from '../components/blog-posts/blog-posts';
import { BlogService } from './blog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BlogPostsComponent],
  template: `
    <bt-creator-blog-posts
      class="ion-page"
      [posts]="service.posts()"
      [isAuthenticated]="service.isAuthenticated()"
      [pageUrl]="service.pageUrl"
      (newPost)="service.newPost()"
      (editPost)="service.editPost($event)"
      (deletePost)="service.deletePost($event)"
      (sectionChange)="service.goToSection($event)"
      (logoutClick)="service.logout()"
    />
  `,
})
export class BlogPostsContainer {
  service = inject(BlogService);

  /** Ionic keeps this page alive under the editor, so re-read on return. */
  ionViewWillEnter(): void {
    void this.service.loadPosts();
  }
}
