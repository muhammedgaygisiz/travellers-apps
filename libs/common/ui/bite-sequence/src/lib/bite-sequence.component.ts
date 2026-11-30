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
  IonItem,
  IonLabel,
  IonList,
  IonSearchbar,
  IonSpinner,
  IonThumbnail,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';

/** One chosen Bite, in the order the sequence shows it. */
export interface BiteSequenceEntry {
  biteId: string;
  name: string;
  place?: string;
  imageUrl?: string;
}

/** A Bite the search found, which may be added to the sequence. */
export interface BiteSequenceCandidate {
  id: string;
  name?: string;
  place?: string;
  imagePath?: string;
}

/** Which way a chosen Bite moves: one place up or one place down. */
export interface BiteSequenceMove {
  biteId: string;
  offset: -1 | 1;
}

/**
 * An ordered choice of Bites: the chosen ones in order, each moved with up and
 * down and removed on its row, and a search below them whose results are
 * added one at a time (issue #2330).
 *
 * The admin app's city landing pages and the Bite Creator app's BiteTrails
 * both pick Bites and put them in order, so they share this one pattern. The
 * component only shows and asks: the host owns the list, the search and the
 * order.
 *
 * Two search styles, because the two hosts search differently. By default the
 * term is submitted, with Enter or the Search button, once it has
 * `minSearchLength` characters - the admin app asks a callable. With `live`
 * every keystroke is a `termChange` and there is no button - the creator app
 * filters the account's own Bites, which it already holds.
 */
@Component({
  selector: 'bite-sequence',
  templateUrl: './bite-sequence.component.html',
  styleUrl: './bite-sequence.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonList,
    IonItem,
    IonLabel,
    IonThumbnail,
    IonButton,
    IonSearchbar,
    IonSpinner,
    TranslocoPipe,
  ],
})
export class BiteSequenceComponent<
  T extends BiteSequenceCandidate = BiteSequenceCandidate,
> {
  readonly entries = input<BiteSequenceEntry[]>([]);
  readonly results = input<T[]>([]);
  readonly searching = input(false);
  /** Full: no more Bites may be added, so the search is not offered. */
  readonly full = input(false);
  readonly live = input(false);
  readonly minSearchLength = input(0);
  /** A Bite without a photo cannot be added, as on a landing page. */
  readonly requirePhoto = input(false);
  readonly searchPlaceholder = input('');
  /** Shown in place of the list while nothing is chosen. */
  readonly emptyText = input('');

  readonly addBite = output<T>();
  readonly removeBite = output<string>();
  readonly moveBite = output<BiteSequenceMove>();
  readonly searchSubmit = output<string>();
  readonly termChange = output<string>();

  readonly term = signal('');

  readonly chosenIds = computed(
    () => new Set(this.entries().map((entry) => entry.biteId)),
  );

  canSearch(): boolean {
    return this.term().trim().length >= this.minSearchLength();
  }

  canAdd(bite: T): boolean {
    return (
      !this.chosenIds().has(bite.id) &&
      (!this.requirePhoto() || !!bite.imagePath)
    );
  }

  onTermChange(term: string): void {
    this.term.set(term);

    if (this.live()) {
      this.termChange.emit(term);
    }
  }

  onSearch(): void {
    if (!this.live() && this.canSearch()) {
      this.searchSubmit.emit(this.term().trim());
    }
  }
}
