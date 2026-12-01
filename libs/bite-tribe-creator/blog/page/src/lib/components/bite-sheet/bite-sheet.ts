import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemDivider,
  IonItemGroup,
  IonLabel,
  IonList,
  IonSearchbar,
  IonThumbnail,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { Bite } from 'model';

/** One day of the trip and its Bites, oldest first. */
interface BiteDay {
  key: string;
  timestamp: number;
  place?: string;
  bites: Bite[];
}

const dayKey = (timestamp: number): string => {
  const date = new Date(timestamp);

  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

/**
 * "Add a Bite" (issue #2394): the trip's Bites grouped by day, oldest day
 * first as the trip went, with a search by name or place. A Bite already in
 * the post is greyed out and marked, the way the Bite list of a BiteTrail does
 * it. Adding one does not close the sheet, so several go in one visit.
 */
@Component({
  selector: 'bt-creator-bite-sheet',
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
    IonSearchbar,
    IonList,
    IonItemGroup,
    IonItemDivider,
    IonItem,
    IonThumbnail,
    IonLabel,
    DatePipe,
    TranslocoPipe,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ 'blog-add-bite' | transloco }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            data-testid="blog-bite-sheet-close"
            [attr.aria-label]="'close' | transloco"
            (click)="closeSheet.emit()"
          >
            <ion-icon slot="icon-only" name="close" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          data-testid="blog-bite-search"
          [placeholder]="'blog-search-trip-bites' | transloco"
          (ionInput)="term.set($event.detail.value ?? '')"
        />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list data-testid="blog-bite-sheet">
        @for (day of days(); track day.key) {
          <ion-item-group>
            <ion-item-divider sticky>
              <ion-label>
                {{ day.timestamp | date: 'EEE d MMM' }}
                @if (day.place) {
                  · {{ day.place }}
                }
              </ion-label>
            </ion-item-divider>
            @for (bite of day.bites; track bite.id) {
              <ion-item
                data-testid="blog-bite-option"
                [class.chosen]="chosen().has(bite.id)"
              >
                <ion-thumbnail slot="start">
                  @if (bite.imagePath) {
                    <img [src]="bite.imagePath" [alt]="bite.name" />
                  }
                </ion-thumbnail>
                <ion-label>
                  <h3>{{ bite.name }}</h3>
                  <p>
                    @if (chosen().has(bite.id)) {
                      {{ 'blog-bite-in-post' | transloco }}
                    } @else {
                      {{ bite.place }}
                    }
                  </p>
                </ion-label>
                @if (!chosen().has(bite.id)) {
                  <ion-button
                    slot="end"
                    size="small"
                    data-testid="blog-bite-add"
                    (click)="addBite.emit(bite)"
                    >{{ 'bite-sequence-add' | transloco }}</ion-button
                  >
                }
              </ion-item>
            }
          </ion-item-group>
        } @empty {
          <p class="empty" data-testid="blog-bite-sheet-empty">
            {{ 'blog-no-matching-bites' | transloco }}
          </p>
        }
      </ion-list>
      <p class="count">
        {{
          (bites().length === 1 ? 'blog-trip-one-bite' : 'blog-trip-bites')
            | transloco: { count: bites().length }
        }}
      </p>
    </ion-content>
  `,
  styles: `
    ion-thumbnail {
      --size: 44px;
      --border-radius: 6px;
      background: var(--ion-color-light);
    }
    ion-item.chosen {
      opacity: 0.5;
    }
    .empty,
    .count {
      color: var(--ion-color-medium);
      font-size: 0.85rem;
      text-align: center;
      padding: 0 1rem;
    }
  `,
})
export class BiteSheetComponent {
  bites = input<Bite[]>([]);
  chosenIds = input<string[]>([]);

  readonly addBite = output<Bite>();
  readonly closeSheet = output<void>();

  protected readonly term = signal('');
  protected readonly chosen = computed(() => new Set(this.chosenIds()));

  /** The trip's Bites matching the search, by day, oldest day first. */
  protected readonly days = computed((): BiteDay[] => {
    const term = this.term().trim().toLowerCase();
    const matching = this.bites()
      .filter(
        (bite) =>
          !term ||
          [bite.name, bite.place].some((text) =>
            text?.toLowerCase().includes(term),
          ),
      )
      .sort(
        (a, b) => (a.createdAtTimestamp ?? 0) - (b.createdAtTimestamp ?? 0),
      );
    const days = new Map<string, BiteDay>();

    for (const bite of matching) {
      const timestamp = bite.createdAtTimestamp ?? 0;
      const key = dayKey(timestamp);
      const day = days.get(key) ?? {
        key,
        timestamp,
        place: bite.city,
        bites: [],
      };

      day.bites.push(bite);
      days.set(key, day);
    }

    return [...days.values()];
  });

  constructor() {
    addIcons({ close });
  }
}
