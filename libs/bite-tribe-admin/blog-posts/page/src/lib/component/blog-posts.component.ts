import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import {
  AlertController,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonSpinner,
  IonThumbnail,
} from '@ionic/angular/standalone';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { AdminBlogPost } from 'bite-tribe-admin/blog-posts-data-access';

/**
 * The Admin App's Blog posts page (issue #2398, screens of epic #2393): the
 * live posts newest first, each with View and Unpublish. Unpublish asks
 * first, naming the post and saying what happens to it.
 */
@Component({
  selector: 'lib-admin-blog-posts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageComponent,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonList,
    IonItem,
    IonThumbnail,
    IonLabel,
    IonButton,
    IonSpinner,
    DatePipe,
    TranslocoPipe,
  ],
  templateUrl: './blog-posts.component.html',
  styleUrl: './blog-posts.component.scss',
})
export class BlogPostsComponent {
  private readonly alertController = inject(AlertController);
  private readonly transloco = inject(TranslocoService);

  readonly posts = input<AdminBlogPost[]>([]);
  readonly loading = input(false);
  readonly loadFailed = input(false);
  /** The id of the post being taken offline. */
  readonly unpublishing = input<string | undefined>(undefined);
  readonly pageUrl = input<(slug: string) => string>((slug) => `/blog/${slug}`);

  readonly reload = output<void>();
  readonly unpublish = output<AdminBlogPost>();
  readonly logoutClick = output<void>();

  async confirmUnpublish(post: AdminBlogPost): Promise<void> {
    const alert = await this.alertController.create({
      header: this.transloco.translate('admin-blog-unpublish-confirm-title'),
      subHeader: post.title,
      message: this.transloco.translate('admin-blog-unpublish-confirm-message'),
      buttons: [
        { text: this.transloco.translate('cancel'), role: 'cancel' },
        {
          text: this.transloco.translate('admin-blog-unpublish'),
          role: 'destructive',
          handler: (): void => this.unpublish.emit(post),
        },
      ],
    });

    await alert.present();
  }
}
