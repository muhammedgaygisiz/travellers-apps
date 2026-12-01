import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { TRIP_BITES } from '../../../story-fixtures';
import { BiteSheetComponent } from '../bite-sheet';

addNecessaryIcons();

export default {
  title: 'Creator/Blog Bite Sheet',
  component: BiteSheetComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `<div style="position: relative; height: 600px"><bt-creator-bite-sheet [bites]="bites" [chosenIds]="chosenIds" /></div>`,
  }),
} as Meta<BiteSheetComponent>;

type Story = StoryObj<BiteSheetComponent>;

/** The trip's Bites by day; the one already in the post is greyed out. */
export const Default: Story = {
  args: { bites: TRIP_BITES, chosenIds: ['bun-cha'] },
};
