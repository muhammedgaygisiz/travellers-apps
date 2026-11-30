import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { BiteSequenceComponent } from '../bite-sequence.component';

addNecessaryIcons();

/** Served from the Storybook build, so Loki never reaches an external host. */
const BITE_IMAGE = 'assets/demo/bite-demo.png';

/**
 * The ordered Bite choice shared by city landing pages and BiteTrails
 * (issue #2330).
 */
export default {
  title: 'Components/Bite Sequence',
  component: BiteSequenceComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
  args: {
    entries: [
      {
        biteId: 'b1',
        name: 'Salmon nigiri',
        place: 'Sushi Ya',
        imageUrl: BITE_IMAGE,
      },
      { biteId: 'b2', name: 'Tuna maki', place: 'Kuchi', imageUrl: BITE_IMAGE },
      { biteId: 'b3', name: 'Chirashi', place: 'Cocolo' },
    ],
    results: [
      {
        id: 'b4',
        name: 'Eel nigiri',
        place: 'Sushi Ya',
        imagePath: BITE_IMAGE,
      },
      {
        id: 'b1',
        name: 'Salmon nigiri',
        place: 'Sushi Ya',
        imagePath: BITE_IMAGE,
      },
    ],
    searchPlaceholder: 'Search Bites',
    emptyText: 'No Bites chosen yet.',
  },
} as Meta<BiteSequenceComponent>;

type Story = StoryObj<BiteSequenceComponent>;

/** Chosen Bites in order, and a submitted search: the landing page's way. */
export const Default: Story = {};

/** Searched as it is typed, with no Search button: the BiteTrail's way. */
export const Live: Story = { args: { live: true } };

export const NothingChosen: Story = { args: { entries: [], results: [] } };

/** No more Bites may be added, so there is no search. */
export const Full: Story = { args: { full: true } };
