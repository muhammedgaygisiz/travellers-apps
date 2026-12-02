import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonItem,
  IonList,
  IonListHeader,
  IonRadio,
  IonRadioGroup,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ModalController,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  dietaryDisputeReasonsFor,
  MAX_DIETARY_VOTE_NOTE_LENGTH,
  type DietaryDisputeReason,
  type DietaryLabel,
  type DietaryLabelTallies,
} from 'model';

/** One label a diner disputes, and why. */
export interface DietaryDisputeChoice {
  label: DietaryLabel;
  reason: DietaryDisputeReason;
}

/** What the sheet hands back when the diner sends it. */
export interface DietaryDisputeSheetResult {
  choices: DietaryDisputeChoice[];
  /** The optional note, trimmed; absent when left empty. */
  note?: string;
}

/**
 * The one sheet a diner disputes a Bite's or a dish's dietary labels from
 * (GitHub issue #2414, `RD-DC-9`), opened from `Disagree?` or from a tap on
 * one of the labels, which then starts ticked.
 *
 * It opens with how many diners disagree with each label, then lists them. The diner ticks each one that did not fit and
 * says why, from the reasons that fit that label alone, and may add a note
 * that goes with every dispute. Nothing here confirms a label: nobody can
 * tell by eating a dish that it is halal or free of an allergen.
 *
 * It is shown through `ModalController`, and dismisses with a
 * {@link DietaryDisputeSheetResult} and the role `confirm` when sent.
 */
@Component({
  selector: 'bt-dietary-dispute-sheet',
  imports: [
    IonButton,
    IonButtons,
    IonCheckbox,
    IonContent,
    IonHeader,
    IonItem,
    IonList,
    IonListHeader,
    IonRadio,
    IonRadioGroup,
    IonTextarea,
    IonTitle,
    IonToolbar,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button data-testid="dietary-dispute-cancel" (click)="cancel()">
            {{ 'cancel' | transloco }}
          </ion-button>
        </ion-buttons>
        <ion-title>{{ 'dietary-dispute-title' | transloco }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            strong
            data-testid="dietary-dispute-send"
            [disabled]="!canSend()"
            (click)="send()"
          >
            {{ 'dietary-vote-send' | transloco }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding" data-testid="dietary-dispute-sheet">
      <!-- How many diners already disagree with each label (issue #2414),
      before the diner adds their own. -->
      <dl class="summary" data-testid="dietary-dispute-summary">
        @for (label of labels(); track label) {
          <div
            class="summary-row"
            [attr.data-testid]="'dietary-dispute-summary-' + label"
          >
            <dt>{{ 'dietary-label-' + label | transloco }}</dt>
            <dd [class.summary-none]="!countOf(label)">
              {{
                summaryKeyOf(countOf(label))
                  | transloco: { count: countOf(label) }
              }}
            </dd>
          </div>
        }
      </dl>

      <p class="hint">{{ 'dietary-dispute-hint' | transloco }}</p>

      @for (label of labels(); track label) {
        <ion-list class="label" lines="none">
          <ion-item>
            <ion-checkbox
              justify="start"
              labelPlacement="end"
              [checked]="isPicked(label)"
              [attr.data-testid]="'dietary-dispute-label-' + label"
              (ionChange)="toggle(label, $event.detail.checked)"
            >
              {{ 'dietary-label-' + label | transloco }}
            </ion-checkbox>
          </ion-item>

          @if (ownDisputes().includes(label)) {
            <p class="own" [attr.data-testid]="'dietary-dispute-own-' + label">
              {{ 'dietary-dispute-own' | transloco }}
            </p>
          }

          @if (isPicked(label)) {
            <ion-radio-group
              class="reasons"
              [value]="reasonOf(label)"
              [attr.data-testid]="'dietary-dispute-reasons-' + label"
              (ionChange)="choose(label, $event.detail.value)"
            >
              <ion-list-header>
                {{
                  'dietary-dispute-reason-header'
                    | transloco
                      : { label: ('dietary-label-' + label | transloco) }
                }}
              </ion-list-header>
              @for (reason of reasonsFor(label); track reason) {
                <ion-item>
                  <!-- md, as on the menu's options: the app runs in ios
                  mode, whose radio draws nothing until it is chosen. -->
                  <ion-radio
                    mode="md"
                    justify="start"
                    labelPlacement="end"
                    [value]="reason"
                    [attr.data-testid]="
                      'dietary-dispute-reason-' + label + '-' + reason
                    "
                  >
                    {{ 'dietary-vote-reason-' + reason | transloco }}
                  </ion-radio>
                </ion-item>
              }
            </ion-radio-group>
          }
        </ion-list>
      }

      <ion-textarea
        class="note"
        fill="outline"
        autoGrow
        data-testid="dietary-dispute-note"
        [label]="'dietary-vote-note-header' | transloco"
        labelPlacement="stacked"
        [helperText]="'dietary-vote-note-message' | transloco"
        [placeholder]="'dietary-vote-note-placeholder' | transloco"
        [maxlength]="maxNoteLength"
        [value]="note()"
        (ionInput)="note.set($event.detail.value ?? '')"
      />
    </ion-content>
  `,
  styles: `
    .summary {
      margin: 0 0 1rem;
    }

    .summary-row {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.4rem 0;
      border-bottom: 1px solid var(--ion-color-light-shade);
      font-size: 0.85rem;

      &:last-child {
        border-bottom: none;
      }

      dt,
      dd {
        margin: 0;
      }

      dd {
        color: var(--ion-color-medium-shade);
        text-align: end;
      }

      dd.summary-none {
        color: var(--ion-color-medium);
      }
    }

    .hint,
    .own {
      color: var(--ion-color-medium-shade);
      font-size: 0.85rem;
      margin: 0 0 0.75rem;
    }

    .own {
      margin: 0 0 0.25rem;
      padding-inline-start: 1rem;
    }

    .label {
      margin-bottom: 0.5rem;
      padding: 0;
    }

    .reasons {
      display: block;
      padding-inline-start: 1.5rem;
    }

    .reasons ion-list-header {
      min-height: 0;
      padding-inline-start: 1rem;
      font-size: 0.85rem;
      font-weight: 600;
    }

    .note {
      margin-top: 1rem;
    }
  `,
})
export class DietaryDisputeSheetComponent implements OnInit {
  private readonly modal = inject(ModalController);

  /** The target's labels, the only ones a diner may dispute here. */
  labels = input<readonly DietaryLabel[]>([]);

  /** The labels the diner disputed before; sending again replaces those. */
  ownDisputes = input<readonly DietaryLabel[]>([]);

  /** How many diners disputed each label, for the summary at the top. */
  tallies = input<DietaryLabelTallies>({});

  /** The label the diner tapped to open the sheet, ticked from the start. */
  preselected = input<DietaryLabel | undefined>(undefined);

  protected readonly maxNoteLength = MAX_DIETARY_VOTE_NOTE_LENGTH;

  /** The ticked labels, each with its reason once one is chosen. */
  readonly picked = signal<
    Partial<Record<DietaryLabel, DietaryDisputeReason | null>>
  >({});

  readonly note = signal('');

  /** Sendable once a label is ticked and every ticked label has a reason. */
  readonly canSend = computed(() => {
    const reasons = Object.values(this.picked());

    return reasons.length > 0 && reasons.every((reason) => !!reason);
  });

  ngOnInit(): void {
    const label = this.preselected();

    if (label && this.labels().includes(label)) {
      this.toggle(label, true);
    }
  }

  protected countOf(label: DietaryLabel): number {
    return this.tallies()[label]?.dispute ?? 0;
  }

  /** One line per count, so a single diner never reads as plural. */
  protected summaryKeyOf(count: number): string {
    if (count === 0) {
      return 'dietary-dispute-summary-none';
    }

    return count === 1
      ? 'dietary-dispute-summary-one'
      : 'dietary-dispute-summary-other';
  }

  protected reasonsFor(label: DietaryLabel): readonly DietaryDisputeReason[] {
    return dietaryDisputeReasonsFor(label);
  }

  protected isPicked(label: DietaryLabel): boolean {
    return label in this.picked();
  }

  protected reasonOf(label: DietaryLabel): DietaryDisputeReason | null {
    return this.picked()[label] ?? null;
  }

  toggle(label: DietaryLabel, checked: boolean): void {
    this.picked.update((picked) => {
      const next = { ...picked };

      if (checked) {
        next[label] = next[label] ?? null;
      } else {
        delete next[label];
      }

      return next;
    });
  }

  /** Keeps a reason only when it fits the label (`RD-DC-9`). */
  choose(label: DietaryLabel, value: unknown): void {
    if (!dietaryDisputeReasonsFor(label).includes(value as never)) {
      return;
    }

    this.picked.update((picked) => ({
      ...picked,
      [label]: value as DietaryDisputeReason,
    }));
  }

  /** The disputes as sent, in the order the labels are listed. */
  result(): DietaryDisputeSheetResult {
    const picked = this.picked();
    const note = this.note().trim();

    return {
      choices: this.labels().flatMap((label) => {
        const reason = picked[label];

        return reason ? [{ label, reason }] : [];
      }),
      ...(note ? { note } : {}),
    };
  }

  cancel(): void {
    void this.modal.dismiss(undefined, 'cancel');
  }

  send(): void {
    if (this.canSend()) {
      void this.modal.dismiss(this.result(), 'confirm');
    }
  }
}
