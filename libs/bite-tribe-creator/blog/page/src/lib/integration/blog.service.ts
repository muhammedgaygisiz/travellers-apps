import { inject, Injectable, signal } from '@angular/core';
import { LoadingController, NavController } from '@ionic/angular/standalone';
import { TranslocoService } from '@jsverse/transloco';
import {
  BlogDataAccessService,
  BlogPostEdit,
} from 'bite-tribe-creator/blog-data-access';
import {
  Bite,
  BiteTrail,
  BlogPost,
  BlogPublishRefusalReason,
  blogPostStatusOf,
  PublicUser,
  Trip,
} from 'model';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { ToastService } from 'toast';
import { linkOrigin } from 'utils';
import { BlogPostRow, BlogTripOption, CreatorSection } from '../blog-types';

/** What the creator is told for each reason `publishBlogPost` refuses. */
const REFUSAL_MESSAGES: Record<BlogPublishRefusalReason, string> = {
  'no-bite': 'blog-post-needs-a-bite',
  'video-not-embeddable': 'blog-video-not-embeddable',
  'video-unavailable': 'blog-video-unavailable',
  'invalid-post': 'blog-post-invalid',
};

/** The refusal's message key, from the callable error's `details.reason`. */
const refusalMessageOf = (error: unknown): string => {
  const reason = (error as { details?: { reason?: unknown } })?.details?.reason;

  return typeof reason === 'string' && reason in REFUSAL_MESSAGES
    ? REFUSAL_MESSAGES[reason as BlogPublishRefusalReason]
    : 'something-went-wrong-please-try-again';
};

/**
 * The Blog section of the Bite Creator app (epic #2393, issue #2394): the
 * list, the trip picker and the editor share this state, as the BiteTrail
 * pages share theirs.
 */
@Injectable({ providedIn: 'root' })
export class BlogService {
  private readonly dataAccess = inject(BlogDataAccessService);
  private readonly navController = inject(NavController);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly loadingController = inject(LoadingController);
  private readonly analytics = inject(AnalyticsService);

  private readonly origin = linkOrigin();

  isAuthenticated = this.dataAccess.isAuthenticated;

  readonly posts = signal<BlogPostRow[]>([]);
  readonly trips = signal<BlogTripOption[]>([]);
  readonly tripsLoading = signal(false);

  readonly post = signal<BlogPost | undefined>(undefined);
  readonly postMissing = signal(false);
  readonly trip = signal<Trip | undefined>(undefined);
  readonly tripBites = signal<Bite[]>([]);
  readonly biteTrails = signal<BiteTrail[]>([]);
  readonly author = signal<PublicUser | undefined>(undefined);
  readonly busy = signal(false);

  /** A post's public page, on QA the QA site. */
  readonly pageUrl = (slug: string): string =>
    `${this.origin}/blog/${encodeURIComponent(slug)}`;

  readonly biteTribeUrl = this.origin;

  async loadPosts(): Promise<void> {
    try {
      const [posts, trips] = await Promise.all([
        this.dataAccess.loadMyPosts(),
        this.dataAccess.loadMyTrips(),
      ]);
      const firstBiteIds = posts.flatMap((post) => {
        const first = post.blocks?.find((block) => block.type === 'bite');

        return first?.type === 'bite' ? [first.biteId] : [];
      });
      const bites = new Map(
        (await this.dataAccess.loadBites(firstBiteIds)).map((bite) => [
          bite.id,
          bite,
        ]),
      );
      const tripTitles = new Map(trips.map((trip) => [trip.id, trip.title]));

      this.posts.set(
        posts.map((post): BlogPostRow => {
          const first = post.blocks?.find((block) => block.type === 'bite');
          const imageUrl =
            first?.type === 'bite'
              ? bites.get(first.biteId)?.imagePath
              : undefined;

          return {
            id: post.id,
            title: post.title,
            tripTitle: tripTitles.get(post.tripId) ?? '',
            status: blogPostStatusOf(post),
            live: post.publishedAtTimestamp !== undefined,
            ...(imageUrl ? { imageUrl } : {}),
            ...(post.slug ? { slug: post.slug } : {}),
          };
        }),
      );
    } catch {
      await this.failed();
    }
  }

  async loadTrips(): Promise<void> {
    this.tripsLoading.set(true);

    try {
      const [trips, posts] = await Promise.all([
        this.dataAccess.loadTripsWithBites(),
        this.dataAccess.loadMyPosts(),
      ]);

      this.trips.set(
        trips.map(({ trip, bites }) => ({
          tripId: trip.id,
          title: trip.title,
          startDate: trip.startDate,
          ...(trip.endDate ? { endDate: trip.endDate } : {}),
          biteCount: bites.length,
          postCount: posts.filter((post) => post.tripId === trip.id).length,
        })),
      );
    } catch {
      await this.failed();
    } finally {
      this.tripsLoading.set(false);
    }
  }

  /** Starts a post titled after the trip, then opens it. */
  async startPost(tripId: string): Promise<void> {
    const trip = this.trips().find((option) => option.tripId === tripId);

    if (!trip || this.busy()) {
      return;
    }

    this.busy.set(true);

    try {
      const postId = await this.dataAccess.createPost(tripId, trip.title);

      void this.navController.navigateForward(['blog', postId], {
        replaceUrl: true,
      });
    } catch {
      await this.failed();
    } finally {
      this.busy.set(false);
    }
  }

  /** Loads a post, its trip and the trip's Bites for the editor. */
  async openEditor(postId: string): Promise<void> {
    this.post.set(undefined);
    this.postMissing.set(false);
    this.trip.set(undefined);
    this.tripBites.set([]);
    this.biteTrails.set([]);

    try {
      const post = await this.dataAccess.loadPost(postId);

      if (!post) {
        this.postMissing.set(true);

        return;
      }

      const [trips, author, biteTrails] = await Promise.all([
        this.dataAccess.loadMyTrips(),
        this.dataAccess.loadOwnProfile(),
        this.dataAccess.loadMyBiteTrails(),
      ]);
      const trip = trips.find((candidate) => candidate.id === post.tripId);

      this.author.set(author);
      this.biteTrails.set(biteTrails);
      this.trip.set(trip);
      this.tripBites.set(trip ? await this.dataAccess.loadTripBites(trip) : []);
      this.post.set(post);
    } catch {
      await this.failed();
    }
  }

  async save(edit: BlogPostEdit): Promise<boolean> {
    const post = this.post();

    if (!post || this.busy()) {
      return false;
    }

    this.busy.set(true);

    try {
      const updatedAtTimestamp = await this.dataAccess.savePost(post.id, edit);

      this.post.set({ ...post, ...edit, updatedAtTimestamp });
      await this.toast.present({
        messageKey: 'blog-post-saved',
        outcome: 'success',
      });

      return true;
    } catch {
      await this.failed();

      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Saves, then puts the post live and says where. */
  async publish(edit: BlogPostEdit): Promise<void> {
    const post = this.post();

    if (!post || this.busy()) {
      return;
    }

    this.busy.set(true);
    const loading = await this.loadingController.create({
      message: this.transloco.translate('blog-publishing'),
      backdropDismiss: false,
    });
    await loading.present();

    try {
      const updatedAtTimestamp = await this.dataAccess.savePost(post.id, edit);
      const slug = await this.dataAccess.publishPost(post.id);
      const now = Date.now();

      this.post.set({
        ...post,
        ...edit,
        updatedAtTimestamp,
        slug,
        publishedAtTimestamp: now,
        firstPublishedAtTimestamp: post.firstPublishedAtTimestamp ?? now,
        publishedVersionTimestamp: updatedAtTimestamp,
        unpublishedAtTimestamp: undefined,
        unpublishedByOperatorAtTimestamp: undefined,
      });
      this.analytics.logEvent(AnalyticsEvent.BlogPostPublished, {
        blog_post: slug,
        first_publish: post.firstPublishedAtTimestamp === undefined,
      });
      await loading.dismiss();
      await this.toast.present({
        messageKey: 'blog-post-published',
        outcome: 'success',
      });
    } catch (error) {
      await loading.dismiss();
      await this.toast.present({
        messageKey: refusalMessageOf(error),
        outcome: 'failure',
      });
    } finally {
      this.busy.set(false);
    }
  }

  async unpublish(): Promise<void> {
    const post = this.post();

    if (!post || this.busy()) {
      return;
    }

    this.busy.set(true);

    try {
      await this.dataAccess.unpublishPost(post.id);

      if (post.slug) {
        this.analytics.logEvent(AnalyticsEvent.BlogPostUnpublished, {
          blog_post: post.slug,
        });
      }
      this.post.set({
        ...post,
        publishedAtTimestamp: undefined,
        publishedVersionTimestamp: undefined,
        unpublishedAtTimestamp: Date.now(),
      });
      await this.toast.present({
        messageKey: 'blog-post-unpublished',
        outcome: 'success',
      });
    } catch {
      await this.failed();
    } finally {
      this.busy.set(false);
    }
  }

  async deletePost(postId: string): Promise<void> {
    try {
      await this.dataAccess.deletePost(postId);
    } catch {
      await this.failed();

      return;
    }

    this.posts.update((posts) => posts.filter((post) => post.id !== postId));
    await this.toast.present({
      messageKey: 'blog-post-deleted',
      outcome: 'success',
    });
  }

  newPost(): void {
    void this.navController.navigateForward(['blog', 'new']);
  }

  editPost(postId: string): void {
    void this.navController.navigateForward(['blog', postId]);
  }

  goToSection(section: CreatorSection): void {
    void this.navController.navigateRoot([
      section === 'blog' ? 'blog' : 'bite-trails',
    ]);
  }

  logout(): void {
    this.dataAccess.logout();
  }

  private async failed(): Promise<void> {
    await this.toast.present({
      messageKey: 'something-went-wrong-please-try-again',
      outcome: 'failure',
    });
  }
}
