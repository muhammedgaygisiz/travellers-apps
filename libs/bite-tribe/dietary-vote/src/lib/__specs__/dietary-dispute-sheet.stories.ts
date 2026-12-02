import {
  applicationConfig,
  Meta,
  moduleMetadata,
  StoryObj,
} from '@storybook/angular';
import { AfterViewInit, Component, input, viewChild } from '@angular/core';
import { IonApp, provideIonicAngular } from '@ionic/angular/standalone';
import type {
  DietaryDisputeReason,
  DietaryLabel,
  DietaryLabelTallies,
} from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { DietaryDisputeSheetComponent } from '../dietary-dispute-sheet.component';

addNecessaryIcons();

/**
 * The sheet with some labels already ticked, so a story shows the reasons
 * each label offers without a click.
 */
@Component({
  selector: 'bt-dietary-dispute-sheet-story',
  imports: [IonApp, DietaryDisputeSheetComponent],
  template: `
    <ion-app>
      <!-- A modal gives its component the ion-page class; so does this. -->
      <bt-dietary-dispute-sheet
        class="ion-page"
        [labels]="labels()"
        [ownDisputes]="ownDisputes()"
        [tallies]="tallies()"
      />
    </ion-app>
  `,
})
class DietaryDisputeSheetStoryComponent implements AfterViewInit {
  labels = input<DietaryLabel[]>([]);
  ownDisputes = input<DietaryLabel[]>([]);
  tallies = input<DietaryLabelTallies>({});
  picked = input<Partial<Record<DietaryLabel, DietaryDisputeReason | null>>>(
    {},
  );

  private readonly sheet = viewChild(DietaryDisputeSheetComponent);

  ngAfterViewInit(): void {
    this.sheet()?.picked.set(this.picked());
  }
}

/** The dispute sheet (GitHub issue #2414). */
export default {
  title: 'Components/Dietary Dispute Sheet',
  component: DietaryDisputeSheetStoryComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
    moduleMetadata({ imports: [DietaryDisputeSheetStoryComponent] }),
  ],
} as Meta<DietaryDisputeSheetStoryComponent>;

type Story = StoryObj<DietaryDisputeSheetStoryComponent>;

/**
 * Nothing ticked yet: Send stays off until a label has a reason. The summary
 * says how many diners disagree with each label, none with nut-free.
 */
export const Empty: Story = {
  args: {
    labels: ['vegan', 'halal', 'nut-free'],
    tallies: { vegan: { dispute: 1 }, halal: { dispute: 3 } },
  },
};

/**
 * Two labels ticked: each offers only the reasons that fit it, and "I got
 * sick" only on the allergen label. The diner disputed halal before.
 */
export const ReasonsPerLabel: Story = {
  args: {
    labels: ['vegan', 'halal', 'nut-free'],
    ownDisputes: ['halal'],
    tallies: { halal: { dispute: 2 } },
    picked: { halal: 'pork-or-alcohol-served', 'nut-free': null },
  },
};
