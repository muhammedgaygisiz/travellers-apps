import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import { AdminBlogPost } from 'bite-tribe-admin/blog-posts-data-access';
import { BlogPostsComponent } from '../blog-posts.component';

addNecessaryIcons();

/** Served from the Storybook build, so Loki never reaches an external host. */
const BITE_IMAGE = 'assets/demo/bite-demo.png';

/** Midday UTC, so the date reads the same in every time zone Loki runs in. */
const DAY = (date: string): number => Date.parse(`${date}T12:00:00Z`);

const POSTS: AdminBlogPost[] = [
  {
    postId: 'hanoi',
    slug: 'hanoi-street-food',
    title: 'Hanoi street food',
    authorName: 'Lena Travels',
    ownerId: 'lena',
    publishedAtTimestamp: DAY('2026-11-30'),
    imageUrl: BITE_IMAGE,
  },
  {
    postId: 'napoli',
    slug: 'napoli-in-a-day',
    title: 'Napoli in a day',
    authorName: 'Marco Eats',
    ownerId: 'marco',
    publishedAtTimestamp: DAY('2026-11-12'),
    imageUrl: BITE_IMAGE,
  },
  {
    postId: 'kyoto',
    slug: 'kyoto-breakfasts',
    title: 'Kyoto breakfasts',
    authorName: '',
    ownerId: 'anon',
    publishedAtTimestamp: DAY('2026-10-02'),
  },
];

export default {
  title: 'Admin/Blog Posts',
  component: BlogPostsComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'BiteTribe Admin' },
      ],
    }),
  ],
  args: {
    pageUrl: (slug: string) => `https://bitetribe.app/blog/${slug}`,
  },
} as Meta<BlogPostsComponent>;

type Story = StoryObj<BlogPostsComponent>;

/** The live posts newest first, each with View and Unpublish (issue #2398). */
export const Default: Story = { args: { posts: POSTS } };

/** One post on its way offline: every Unpublish waits for it. */
export const Unpublishing: Story = {
  args: { posts: POSTS, unpublishing: 'napoli' },
};

/** Nothing live yet. */
export const Empty: Story = { args: { posts: [] } };

/** The list could not be read: said, with a retry, not shown as empty. */
export const LoadFailed: Story = { args: { loadFailed: true } };
