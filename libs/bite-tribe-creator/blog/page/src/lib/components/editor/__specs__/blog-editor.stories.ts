import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import {
  AVATAR_IMAGE,
  LOCAL_VIDEO_THUMBNAIL,
  STORY_POST,
  STORY_TRAILS,
  TRIP_BITES,
} from '../../../story-fixtures';
import { BlogEditorComponent } from '../blog-editor';

addNecessaryIcons();

export default {
  title: 'Creator/Blog Editor',
  component: BlogEditorComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'BiteTribe Creator' },
      ],
    }),
  ],
  args: {
    post: STORY_POST,
    tripTitle: 'Southeast Asia 2026',
    tripBites: TRIP_BITES,
    authorName: 'Lena Travels',
    authorPhotoUrl: AVATAR_IMAGE,
  },
  parameters: { lokiSettle: { resetScroll: true } },
} as Meta<BlogEditorComponent>;

type Story = StoryObj<BlogEditorComponent>;

/**
 * A draft with a text block, a heading and two Bites (screen 2 of epic
 * #2393). The address under the title is the one the first publish will fix.
 */
export const Default: Story = {};

/** Live: the address is fixed, and Unpublish is offered. */
export const Published: Story = {
  args: {
    post: {
      ...STORY_POST,
      slug: 'hanoi-street-food',
      publishedAtTimestamp: 2,
      publishedVersionTimestamp: 1,
    },
  },
};

/** A post as it starts: the title only. */
export const NewPost: Story = {
  args: { post: { ...STORY_POST, blocks: [] } },
};

/** A YouTube video in the post (issue #2395), shown by its thumbnail. */
export const WithVideo: Story = {
  args: {
    post: {
      ...STORY_POST,
      blocks: [
        ...STORY_POST.blocks.slice(1),
        { id: 'video', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
      ],
    },
  },
  render: (args) => ({
    props: { ...args, videoThumbnail: LOCAL_VIDEO_THUMBNAIL },
  }),
};

/** A linked BiteTrail at the end of the post (issue #2396). */
export const WithTrail: Story = {
  args: {
    post: {
      ...STORY_POST,
      blocks: [
        ...STORY_POST.blocks.slice(1),
        { id: 'trail', type: 'biteTrail', biteTrailId: 'trail-hanoi' },
      ],
    },
    biteTrails: STORY_TRAILS,
  },
};
