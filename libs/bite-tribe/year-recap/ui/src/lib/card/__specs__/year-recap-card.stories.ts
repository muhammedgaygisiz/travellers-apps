import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import type { Bite } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { YearRecapCardComponent } from '../year-recap-card.component';

addNecessaryIcons();

const photo = (id: string): Bite =>
  ({ id, image: '', imagePath: 'assets/demo/bite-demo.png' }) as Bite;

/** The home page's way into the year-end recap. */
const meta: Meta<YearRecapCardComponent> = {
  title: 'Components/Year Recap Card',
  component: YearRecapCardComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `
      <div style="padding: 16px">
        <bt-year-recap-card [card]="card" />
      </div>
    `,
  }),
};

export default meta;

type Story = StoryObj<YearRecapCardComponent>;

/** With at least one Bite in the year: three of the member's photos. */
export const YourYear: Story = {
  args: {
    card: {
      year: 2026,
      hasBites: true,
      photoBites: [photo('a'), photo('b'), photo('c')],
    },
  },
};

/** Without one: the tribe's year and the logo. */
export const TheTribesYear: Story = {
  args: { card: { year: 2026, hasBites: false, photoBites: [] } },
};
