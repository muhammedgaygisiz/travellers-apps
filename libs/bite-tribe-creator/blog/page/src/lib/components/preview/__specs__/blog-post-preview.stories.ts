import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { getIonicConfig } from 'utils';
import {
  AVATAR_IMAGE,
  LOCAL_VIDEO_THUMBNAIL,
  STORY_BLOCKS,
  STORY_TRAILS,
  TRIP_BITES,
} from '../../../story-fixtures';
import { BlogPostPreviewComponent } from '../blog-post-preview';

export default {
  title: 'Creator/Blog Post Preview',
  component: BlogPostPreviewComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
} as Meta<BlogPostPreviewComponent>;

type Story = StoryObj<BlogPostPreviewComponent>;

/** The post as the public page will lay it out (screen 3 of epic #2393). */
export const Default: Story = {
  args: {
    title: 'Hanoi street food',
    authorName: 'Lena Travels',
    authorPhotoUrl: AVATAR_IMAGE,
    blocks: STORY_BLOCKS,
    bites: TRIP_BITES,
  },
};

/** A video, shown by its thumbnail with a play button (issue #2395). */
export const WithVideo: Story = {
  args: {
    ...Default.args,
    blocks: [
      { id: 'h', type: 'heading', text: 'The night market' },
      { id: 'video', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
    ],
  },
  render: (args) => ({
    props: { ...args, videoThumbnail: LOCAL_VIDEO_THUMBNAIL },
  }),
};

/** The post ends on its BiteTrail, with Follow (issue #2396). */
export const WithTrail: Story = {
  args: {
    ...Default.args,
    blocks: [
      ...STORY_BLOCKS.slice(1),
      { id: 'trail', type: 'biteTrail', biteTrailId: 'trail-hanoi' },
    ],
    biteTrails: STORY_TRAILS,
  },
};
