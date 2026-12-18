import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import {
  IonChip,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonModal,
  IonNote,
  IonRadio,
  IonRadioGroup,
  IonText,
  IonToggle,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DEFAULT_DIETARY_FILTER_SETTINGS,
  DIETARY_FILTER_SOURCES,
  type DietaryFilterSettings,
  type DietaryFilterSource,
  type DietaryLabel,
} from 'model';

/**
 * The dietary filter's chip (GitHub issue #2200), on the feed, search, the
 * restaurant page and the menu.
 *
 * It names the member's choices while the filter is on. Off, it shows only
 * the leaf struck through, and says it is off to screen readers, so a
 * shorter list never reads as all there is. Tapping it opens
 * a sheet to switch the filter off and on, and to limit it to what
 * restaurants declare or let it reach what diners report. A member without a
 * label among their choices has no filter, and the chip renders nothing.
 *
 * It holds no state: the settings come in, and every change goes out.
 */
@Component({
  selector: 'bt-dietary-filter',
  imports: [
    IonChip,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonModal,
    IonNote,
    IonRadio,
    IonRadioGroup,
    IonText,
    IonToggle,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (labels().length) {
      <ion-chip
        data-testid="dietary-filter-chip"
        [class.off]="!settings().enabled"
        [attr.aria-pressed]="settings().enabled"
        [attr.aria-label]="
          settings().enabled ? null : ('dietary-filter-off' | transloco)
        "
        (click)="open.set(true)"
      >
        @if (settings().enabled) {
          <ion-icon name="leaf-outline" aria-hidden="true" />
          <ion-text color="secondary" data-testid="dietary-filter-chip-text">
            @for (label of labels(); track label; let last = $last) {
              {{ 'dietary-label-' + label | transloco }}{{ last ? '' : ' · ' }}
            }
          </ion-text>
        } @else {
          <span class="struck-icon" aria-hidden="true">
            <ion-icon name="leaf-outline" />
          </span>
        }
      </ion-chip>

      <ion-modal
        [isOpen]="open()"
        [initialBreakpoint]="0.5"
        [breakpoints]="[0, 0.5, 0.75]"
        (didDismiss)="open.set(false)"
      >
        <ng-template>
          <ion-list class="sheet" data-testid="dietary-filter-sheet">
            <ion-list-header>
              <ion-label>{{ 'dietary-filter-title' | transloco }}</ion-label>
            </ion-list-header>

            <ion-item lines="full">
              <ion-toggle
                data-testid="dietary-filter-toggle"
                [checked]="settings().enabled"
                (ionChange)="enabledChange.emit($event.detail.checked)"
              >
                {{ 'dietary-filter-toggle' | transloco }}
              </ion-toggle>
            </ion-item>

            <ion-radio-group
              [value]="settings().source"
              (ionChange)="emitSource($event.detail.value)"
            >
              @for (source of sources; track source) {
                <ion-item lines="none">
                  <ion-radio
                    justify="space-between"
                    [value]="source"
                    [disabled]="!settings().enabled"
                    [attr.data-testid]="'dietary-filter-source-' + source"
                  >
                    <ion-label class="ion-text-wrap">
                      {{ 'dietary-filter-source-' + source | transloco }}
                      <ion-note class="source-hint">
                        {{
                          'dietary-filter-source-' + source + '-hint'
                            | transloco
                        }}
                      </ion-note>
                    </ion-label>
                  </ion-radio>
                </ion-item>
              }
            </ion-radio-group>

            <p class="settings-hint ion-padding-horizontal">
              {{ 'dietary-filter-settings-hint' | transloco }}
            </p>
          </ion-list>
        </ng-template>
      </ion-modal>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    /* The same chip as the feed's other controls, wherever it sits. */
    ion-chip {
      --background: var(--background-color);
      border: 1px solid var(--border-color);
      cursor: pointer;
      white-space: nowrap;
      max-width: 100%;
    }

    ion-chip ion-icon {
      margin-inline-start: 0;
      margin-inline-end: 0.5rem;
      color: var(--ion-color-secondary);
    }

    /*
     * Off, the chip keeps its white background and shows only the leaf,
     * struck through: an outlined, see-through chip looked broken once the
     * feed scrolled behind it. The leaf sits in a wrapper that draws the
     * strike, and Ionic sizes only an icon slotted straight into the chip.
     */
    .struck-icon {
      position: relative;
      display: inline-flex;
    }

    .struck-icon ion-icon {
      margin: 0;
      font-size: 1.4285714286em;
    }

    .struck-icon::after {
      content: '';
      position: absolute;
      top: 50%;
      left: -2px;
      right: -2px;
      height: 2px;
      border-radius: 1px;
      background: var(--ion-color-secondary);
      box-shadow: 0 0 0 1.5px var(--background-color);
      transform: translateY(-50%) rotate(-45deg);
    }

    .source-hint {
      display: block;
      font-size: 0.8rem;
      margin-top: 0.15rem;
    }

    .settings-hint {
      color: var(--ion-color-medium-shade);
      font-size: 0.8rem;
    }
  `,
})
export class DietaryFilterComponent {
  /** The labels among the member's choices; none renders no chip. */
  labels = input<readonly DietaryLabel[]>([]);

  settings = input<DietaryFilterSettings>(DEFAULT_DIETARY_FILTER_SETTINGS);

  readonly enabledChange = output<boolean>();
  readonly sourceChange = output<DietaryFilterSource>();

  protected readonly sources = DIETARY_FILTER_SOURCES;

  /** Whether the sheet is open. */
  readonly open = signal(false);

  emitSource(value: unknown): void {
    if ((DIETARY_FILTER_SOURCES as readonly unknown[]).includes(value)) {
      this.sourceChange.emit(value as DietaryFilterSource);
    }
  }
}
