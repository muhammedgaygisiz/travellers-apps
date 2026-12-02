import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import { BITE_IMAGE } from '../../../story-fixtures';
import { BlogPostsComponent } from '../blog-posts';

addNecessaryIcons();

export default {
  title: 'Creator/Blog Posts',
  component: BlogPostsComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'BiteTribe Creator' },
      ],
    }),
  ],
  args: { isAuthenticated: true },
} as Meta<BlogPostsComponent>;

type Story = StoryObj<BlogPostsComponent>;

/**
 * One post in each state (screen 1 of epic #2393): live, live with changes
 * not saved to the page yet, and a draft. View shows for the live ones only.
 */
export const Default: Story = {
  args: {
    posts: [
      {
        id: 'hanoi',
        title: 'Hanoi street food',
        tripTitle: 'Southeast Asia 2026',
        status: 'published',
        live: true,
        slug: 'hanoi-street-food',
        imageUrl: BITE_IMAGE,
      },
      {
        id: 'bangkok',
        title: 'Bangkok at night',
        tripTitle: 'Southeast Asia 2026',
        status: 'changed',
        live: true,
        slug: 'bangkok-at-night',
        imageUrl: BITE_IMAGE,
      },
      {
        id: 'napoli',
        title: 'Napoli in a day',
        tripTitle: 'Italy spring',
        status: 'draft',
        live: false,
      },
    ],
  },
};

/**
 * A post an Operator took offline (issue #2398): the red mark tells the
 * creator why it is no longer live. Publishing it again is allowed.
 */
export const UnpublishedByBiteTribe: Story = {
  args: {
    posts: [
      {
        id: 'hanoi',
        title: 'Hanoi street food',
        tripTitle: 'Southeast Asia 2026',
        status: 'takenDown',
        live: false,
        slug: 'hanoi-street-food',
        imageUrl: BITE_IMAGE,
      },
    ],
  },
};

/** No post yet: the list invites the first. */
export const Empty: Story = { args: { posts: [] } };
