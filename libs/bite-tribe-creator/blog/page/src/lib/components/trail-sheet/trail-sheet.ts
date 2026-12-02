import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonThumbnail,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { BiteTrail } from 'model';

/** A trail the sheet lists, and whether it shares Bites with the post's trip. */
interface TrailOption {
  trail: BiteTrail;
  biteCount: number;
  fromTrip: boolean;
}

/**
 * "Link a BiteTrail" (issue #2396): the creator's own BiteTrails. Those that
 * share a Bite with the post's trip come first, marked "From this trip": a
 * BiteTrail does not store the trip it was made from, so the shared Bites are
 * the only sign. A trail already linked in the post offers no Add.
 */
@Component({
  selector: 'bt-creator-trail-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Ionic lays a modal's header and scrolling content out on an `ion-page`.
  host: { class: 'ion-page' },
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonList,
    IonItem,
    IonThumbnail,
    IonLabel,
    IonBadge,
    TranslocoPipe,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ 'blog-add-trail' | transloco }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            data-testid="blog-trail-sheet-close"
            [attr.aria-label]="'close' | transloco"
            (click)="closeSheet.emit()"
          >
            <ion-icon slot="icon-only" name="close" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list data-testid="blog-trail-sheet">
        @for (option of options(); track option.trail.id) {
          <ion-item data-testid="blog-trail-option">
            <ion-thumbnail slot="start">
              @if (option.trail.imagePath) {
                <img [src]="option.trail.imagePath" [alt]="option.trail.name" />
              }
            </ion-thumbnail>
            <ion-label>
              <h3>{{ option.trail.name }}</h3>
              <p>
                {{
                  (option.biteCount === 1
                    ? 'blog-trip-one-bite'
                    : 'blog-trip-bites'
                  ) | transloco: { count: option.biteCount }
                }}
              </p>
              @if (option.fromTrip) {
                <ion-badge color="primary" data-testid="blog-trail-from-trip">{{
                  'blog-trail-from-trip' | transloco
                }}</ion-badge>
              }
            </ion-label>
            @if (linked().has(option.trail.id)) {
              <span slot="end" class="linked">{{
                'blog-trail-linked' | transloco
              }}</span>
            } @else {
              <ion-button
                slot="end"
                size="small"
                data-testid="blog-trail-add"
                (click)="addTrail.emit(option.trail.id)"
                >{{ 'bite-sequence-add' | transloco }}</ion-button
              >
            }
          </ion-item>
        } @empty {
          <p class="empty" data-testid="blog-trail-sheet-empty">
            {{ 'blog-no-bite-trails' | transloco }}
          </p>
        }
      </ion-list>
    </ion-content>
  `,
  styles: `
    ion-thumbnail {
      --size: 44px;
      --border-radius: 6px;
      background: var(--ion-color-light);
    }
    .linked,
    .empty {
      color: var(--ion-color-medium);
      font-size: 0.85rem;
    }
    .empty {
      text-align: center;
      padding: 1rem;
    }
  `,
})
export class TrailSheetComponent {
  biteTrails = input<BiteTrail[]>([]);
  /** The Bites of the post's trip, to tell which trails were made from it. */
  tripBiteIds = input<string[]>([]);
  /** The trails the post already links. */
  linkedIds = input<string[]>([]);

  readonly addTrail = output<string>();
  readonly closeSheet = output<void>();

  protected readonly linked = computed(() => new Set(this.linkedIds()));

  /** Trails from this trip first, then the rest, each by name. */
  protected readonly options = computed((): TrailOption[] => {
    const tripBites = new Set(this.tripBiteIds());

    return this.biteTrails()
      .map((trail) => ({
        trail,
        biteCount: trail.biteIds?.length ?? 0,
        fromTrip: (trail.biteIds ?? []).some((id) => tripBites.has(id)),
      }))
      .sort(
        (a, b) =>
          Number(b.fromTrip) - Number(a.fromTrip) ||
          (a.trail.name ?? '').localeCompare(b.trail.name ?? ''),
      );
  });

  constructor() {
    addIcons({ close });
  }
}
