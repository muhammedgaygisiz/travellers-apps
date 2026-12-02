import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import { BlogPostsComponent } from '../component/blog-posts.component';
import { BlogPostsService } from './blog-posts.service';

@Component({
  template: `<lib-admin-blog-posts
    class="ion-page"
    [posts]="service.posts()"
    [loading]="service.loading()"
    [loadFailed]="service.loadFailed()"
    [unpublishing]="service.unpublishing()"
    [pageUrl]="service.pageUrl"
    (reload)="service.load()"
    (unpublish)="service.unpublish($event)"
    (logoutClick)="service.logout()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BlogPostsComponent],
})
export class BlogPostsContainer implements OnInit {
  readonly service = inject(BlogPostsService);

  /** Read on every visit: creators publish between visits. */
  ngOnInit(): void {
    void this.service.load();
  }
}
