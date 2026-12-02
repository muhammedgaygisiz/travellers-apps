import { Injectable } from '@angular/core';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { PUBLISHED_BLOG_POSTS_COLLECTION, PublishedBlogPost } from 'model';

/** A live blog post, as the Operator's list shows it. */
export interface AdminBlogPost {
  postId: string;
  slug: string;
  title: string;
  authorName: string;
  ownerId: string;
  publishedAtTimestamp: number;
  /** The first Bite's photo, to tell posts apart at a glance. */
  imageUrl?: string;
}

type LivePost = Extract<PublishedBlogPost, { status: 'published' }>;

const toRow = (post: LivePost): AdminBlogPost => {
  const firstBite = post.blocks?.find((block) => block.type === 'bite');

  return {
    postId: post.postId,
    slug: post.slug,
    title: post.title,
    authorName: post.authorName,
    ownerId: post.ownerId,
    publishedAtTimestamp: post.publishedAtTimestamp,
    ...(firstBite?.type === 'bite' && firstBite.imageUrl
      ? { imageUrl: firstBite.imageUrl }
      : {}),
  };
};

/**
 * The calls behind the Admin App's Blog posts page (issue #2398).
 *
 * The list reads the public copies directly: the rules let anyone read a live
 * one, so listing them needs no callable. Taking one down does, because only
 * the `unpublishBlogPostAsOperator` callable may write a tombstone and mark
 * another account's draft.
 *
 * Errors are not swallowed: an Operator told a post is down when it is not
 * will not look at it again.
 */
@Injectable({ providedIn: 'root' })
export class BlogPostsDataAccessService {
  /** Every live post, newest first. */
  async listPublished(): Promise<AdminBlogPost[]> {
    const result = await FirebaseFirestore.getCollection<LivePost>({
      reference: PUBLISHED_BLOG_POSTS_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          {
            type: 'where',
            fieldPath: 'status',
            opStr: '==',
            value: 'published',
          },
        ],
      },
    });

    return (result?.snapshots ?? [])
      .flatMap((snapshot) => (snapshot.data ? [toRow(snapshot.data)] : []))
      .sort((a, b) => b.publishedAtTimestamp - a.publishedAtTimestamp);
  }

  /** Takes a creator's post offline. The creator keeps the draft. */
  async unpublish(postId: string): Promise<boolean> {
    const { data } = await FirebaseFunctions.callByName<
      { postId: string },
      { unpublished: boolean }
    >({ name: 'unpublishBlogPostAsOperator', data: { postId } });

    return data?.unpublished ?? false;
  }
}
