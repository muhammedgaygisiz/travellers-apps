import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { LOCAL_VIDEO_THUMBNAIL } from '../../../story-fixtures';
import { VideoSheetComponent } from '../video-sheet';

addNecessaryIcons();

/** Types a link into the sheet, as `ion-input` reports it, and lets it paint. */
const paste = async (
  canvasElement: HTMLElement,
  link: string,
): Promise<void> => {
  canvasElement
    .querySelector('[data-testid="blog-video-link"]')
    ?.dispatchEvent(new CustomEvent('ionInput', { detail: { value: link } }));
  // Two frames: one for the change detection, one for Ionic to paint.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
};

export default {
  title: 'Creator/Blog Video Sheet',
  component: VideoSheetComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: { ...args, thumbnail: LOCAL_VIDEO_THUMBNAIL },
    template: `<div style="position: relative; height: 600px"><bt-creator-video-sheet [thumbnail]="thumbnail" /></div>`,
  }),
} as Meta<VideoSheetComponent>;

type Story = StoryObj<VideoSheetComponent>;

/** A YouTube link pasted: its thumbnail, ready to add (issue #2395). */
export const Default: Story = {
  play: async ({ canvasElement }) =>
    paste(canvasElement, 'https://youtu.be/dQw4w9WgXcQ'),
};

/** A link that names no YouTube video is refused with a message. */
export const NotYouTube: Story = {
  play: async ({ canvasElement }) =>
    paste(canvasElement, 'https://vimeo.com/123456'),
};
