import type { BlogPostStatus } from 'model';

/** One row of the creator's Blog list (issue #2394, screen 1 of epic #2393). */
export interface BlogPostRow {
  id: string;
  title: string;
  tripTitle: string;
  status: BlogPostStatus;
  /** The first Bite's photo, when the post has one. */
  imageUrl?: string;
  /** Set once the post went live, so View can open its page. */
  slug?: string;
  /** Live right now: View is offered only then. */
  live: boolean;
}

/** A trip the new-post picker offers. */
export interface BlogTripOption {
  tripId: string;
  title: string;
  startDate: string;
  endDate?: string;
  biteCount: number;
  postCount: number;
}

/** The two sections of the Bite Creator app. */
export type CreatorSection = 'bite-trails' | 'blog';
