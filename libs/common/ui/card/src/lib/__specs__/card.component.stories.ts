import { CardComponent } from '../card.component';
import {
  applicationConfig,
  Meta,
  moduleMetadata,
  StoryObj,
} from '@storybook/angular-vite';
import { getIonicConfig } from 'utils';
import {
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  provideIonicAngular,
} from '@ionic/angular';

export default {
  title: 'Components/Card',
  component: CardComponent,
  decorators: [
    // The template projects Ionic's card parts into `ta-card`, so the story
    // imports them itself; on Ionic 9 nothing else defines them (issue #2441).
    moduleMetadata({
      imports: [IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent],
    }),
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
} as Meta<CardComponent>;

type Story = StoryObj<CardComponent>;

export const Example: Story = {
  args: {
    entry: {
      id: 'some-id',
      src: 'assets/demo/bite-demo.png',
      name: 'Peaches',
      price: 0.2,
    },
  },
  render: (args) => ({
    props: { ...args },
    template: `
      <ta-card>
      <ion-card-header>
        <ion-card-title>Marrakech</ion-card-title>
        <ion-card-subtitle>MOST SEARCHED IN</ion-card-subtitle>
      </ion-card-header>

      <ion-card-content>
        <div>
          <img [src]="entry?.src"/>
          <h2>{{entry?.name}}</h2>
          <h1>{{entry?.price | currency}}</h1>
        </div>
      </ion-card-content>
    </ta-card>
    `,
  }),
};
