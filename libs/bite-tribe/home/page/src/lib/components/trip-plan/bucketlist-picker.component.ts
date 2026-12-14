import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  IonButton,
  IonItem,
  IonLabel,
  IonList,
  IonRadio,
  IonRadioGroup,
  IonText,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Bucketlist } from 'model';

/**
 * The sheet that links one of the user's Bucket Lists as a trip's plan
 * (issue #2501, canvas screen 1b). The current plan starts selected.
 */
@Component({
  selector: 'bt-bucketlist-picker',
  templateUrl: './bucketlist-picker.component.html',
  styleUrl: './bucketlist-picker.component.scss',
  imports: [
    IonButton,
    IonItem,
    IonLabel,
    IonList,
    IonRadio,
    IonRadioGroup,
    IonText,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BucketlistPickerComponent {
  readonly bucketlists = input<readonly Bucketlist[]>([]);
  readonly selectedId = input<string | undefined>();

  readonly pick = output<string>();

  protected readonly choice = linkedSignal(() => this.selectedId());

  protected onChange(event: CustomEvent<{ value?: string }>): void {
    this.choice.set(event.detail.value);
  }

  protected link(): void {
    const id = this.choice();

    if (id) {
      this.pick.emit(id);
    }
  }
}
