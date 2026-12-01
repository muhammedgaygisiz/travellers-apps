import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { STORY_TRAILS, TRIP_BITES } from '../../../story-fixtures';
import { TrailSheetComponent } from '../trail-sheet';

addNecessaryIcons();

export default {
  title: 'Creator/Blog Trail Sheet',
  component: TrailSheetComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `<div style="position: relative; height: 600px"><bt-creator-trail-sheet [biteTrails]="biteTrails" [tripBiteIds]="tripBiteIds" [linkedIds]="linkedIds" /></div>`,
  }),
} as Meta<TrailSheetComponent>;

type Story = StoryObj<TrailSheetComponent>;

/** The trail made from this trip first, marked (issue #2396). */
export const Default: Story = {
  args: {
    biteTrails: STORY_TRAILS,
    tripBiteIds: TRIP_BITES.map((bite) => bite.id),
    linkedIds: [],
  },
};

/** No BiteTrail yet: the creator is told where to make one. */
export const WithoutTrails: Story = {
  args: { biteTrails: [], tripBiteIds: [], linkedIds: [] },
};
