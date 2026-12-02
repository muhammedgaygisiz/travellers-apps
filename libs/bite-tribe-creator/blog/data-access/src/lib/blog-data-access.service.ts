import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { TripApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import {
  Bite,
  BiteTrail,
  BLOG_POSTS_COLLECTION,
  BlogBlock,
  BlogPost,
  PublicUser,
  Trip,
} from 'model';
import { AuthService } from 'ta-firestore';

const BITES_COLLECTION = 'bites';
const USERS_COLLECTION = 'users';
const BITE_TRAILS_COLLECTION = 'biteTrails';

/** A trip as the new-post picker lists it. */
export interface BlogTrip {
  trip: Trip;
  /** The trip's Bites, newest first, as `TripApiService` reads them. */
  bites: Bite[];
}

/** What a save writes: the parts of a draft a creator edits. */
export interface BlogPostEdit {
  title: string;
  blocks: BlogBlock[];
}

/**
 * The Bite Creator app's blog posts (epic #2393, issue #2394).
 *
 * A draft is a client write to `/blogPosts`, private to its owner by the
 * rules. Publishing and unpublishing go through the callables of issue #2400,
 * which check the draft again and write the public copy no client may write.
 * Errors reach the caller: a creator told a post went live when it did not
 * would not look again.
 */
@Injectable({ providedIn: 'root' })
export class BlogDataAccessService {
  private readonly authService = inject(AuthService);
  private readonly tripApi = inject(TripApiService);
  private readonly storeService = inject(BiteTribeStoreService);

  isAuthenticated = toSignal(this.storeService.isAuthenticated$, {
    initialValue: false,
  });

  logout(): void {
    this.storeService.logout();
  }

  /** The signed-in account's name and photo, as a post's author. */
  async loadOwnProfile(): Promise<PublicUser | undefined> {
    const uid = this.requireUid();
    const result = await FirebaseFirestore.getDocument({
      reference: `${USERS_COLLECTION}/${uid}`,
    });

    return result.snapshot.data
      ? ({ ...result.snapshot.data, userId: uid } as PublicUser)
      : undefined;
  }

  private requireUid(): string {
    const uid = this.authService.getUser()?.uid;

    if (!uid) {
      throw new Error('User not authenticated');
    }

    return uid;
  }

  /** The signed-in account's posts, newest edit first. */
  async loadMyPosts(): Promise<BlogPost[]> {
    const uid = this.requireUid();
    const result = await FirebaseFirestore.getCollection({
      reference: BLOG_POSTS_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          { type: 'where', fieldPath: 'ownerId', opStr: '==', value: uid },
        ],
      },
    });

    return (result?.snapshots ?? [])
      .map((snapshot) => ({ ...snapshot.data, id: snapshot.id }) as BlogPost)
      .sort(
        (a, b) =>
          (b.updatedAtTimestamp ?? b.createdAtTimestamp ?? 0) -
          (a.updatedAtTimestamp ?? a.createdAtTimestamp ?? 0),
      );
  }

  /** One of the account's own posts; `undefined` for any other id. */
  async loadPost(postId: string): Promise<BlogPost | undefined> {
    const uid = this.requireUid();

    try {
      const result = await FirebaseFirestore.getDocument({
        reference: `${BLOG_POSTS_COLLECTION}/${postId}`,
      });
      const data = result.snapshot.data;

      return data && data['ownerId'] === uid
        ? ({ ...data, id: result.snapshot.id } as BlogPost)
        : undefined;
    } catch {
      // The rules refuse reading another account's draft.
      return undefined;
    }
  }

  async loadMyTrips(): Promise<Trip[]> {
    return this.tripApi.loadMyTrips();
  }

  async loadTripBites(trip: Trip): Promise<Bite[]> {
    return this.tripApi.loadTripBites(trip);
  }

  /** Every trip with its Bites, for the picker's counts. */
  async loadTripsWithBites(): Promise<BlogTrip[]> {
    const trips = await this.loadMyTrips();

    return Promise.all(
      trips.map(async (trip) => ({
        trip,
        bites: await this.loadTripBites(trip),
      })),
    );
  }

  /** The account's own BiteTrails, for a post's Trail block (issue #2396). */
  async loadMyBiteTrails(): Promise<BiteTrail[]> {
    const uid = this.requireUid();
    const result = await FirebaseFirestore.getCollection({
      reference: BITE_TRAILS_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          { type: 'where', fieldPath: 'ownerId', opStr: '==', value: uid },
        ],
      },
    });

    return (result?.snapshots ?? []).map(
      (snapshot) => ({ ...snapshot.data, id: snapshot.id }) as BiteTrail,
    );
  }

  /** The photo, name and place of the given Bites, for the list's thumbnails. */
  async loadBites(biteIds: string[]): Promise<Bite[]> {
    const bites = await Promise.all(
      [...new Set(biteIds)].map(async (biteId) => {
        try {
          const result = await FirebaseFirestore.getDocument({
            reference: `${BITES_COLLECTION}/${biteId}`,
          });

          return result.snapshot.data
            ? ({ ...result.snapshot.data, id: result.snapshot.id } as Bite)
            : undefined;
        } catch {
          return undefined;
        }
      }),
    );

    return bites.filter((bite): bite is Bite => !!bite);
  }

  /** Starts a post about the trip, with its title only (decided 1 Dec 2026). */
  async createPost(tripId: string, title: string): Promise<string> {
    const ownerId = this.requireUid();
    const now = Date.now();
    const result = await FirebaseFirestore.addDocument({
      reference: BLOG_POSTS_COLLECTION,
      data: {
        ownerId,
        tripId,
        title,
        blocks: [],
        createdAt: new Date(now).toISOString(),
        createdAtTimestamp: now,
        updatedAt: new Date(now).toISOString(),
        updatedAtTimestamp: now,
      },
    });

    return result.reference.id;
  }

  /** Saves the creator's edit. Returns the new `updatedAtTimestamp`. */
  async savePost(postId: string, edit: BlogPostEdit): Promise<number> {
    const now = Date.now();

    await FirebaseFirestore.updateDocument({
      reference: `${BLOG_POSTS_COLLECTION}/${postId}`,
      data: {
        title: edit.title,
        blocks: edit.blocks,
        updatedAt: new Date(now).toISOString(),
        updatedAtTimestamp: now,
      },
    });

    return now;
  }

  /** Deletes the draft; `deletePublishedBlogPostOnDraftDelete` takes its page. */
  async deletePost(postId: string): Promise<void> {
    await FirebaseFirestore.deleteDocument({
      reference: `${BLOG_POSTS_COLLECTION}/${postId}`,
    });
  }

  async publishPost(postId: string): Promise<string> {
    const { data } = await FirebaseFunctions.callByName<
      { postId: string },
      { slug: string }
    >({ name: 'publishBlogPost', data: { postId } });

    return data.slug;
  }

  async unpublishPost(postId: string): Promise<void> {
    await FirebaseFunctions.callByName<
      { postId: string },
      { unpublished: boolean }
    >({ name: 'unpublishBlogPost', data: { postId } });
  }
}
