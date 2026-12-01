import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { PageComponent } from 'common/ui/page';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonIcon,
  IonInput,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTextarea,
} from '@ionic/angular/standalone';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Bite, BiteTrail, BiteTrailEdit, PublicUser } from 'model';
import {
  BiteSequenceComponent,
  BiteSequenceEntry,
  BiteSequenceMove,
} from 'bite-sequence';
import { CurrencySelectorComponent } from 'currency-selector';
import { currencyCodes, getLocalizedCurrencyName, linkOrigin } from 'utils';
import { ImageUploadComponent } from 'image-upload';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { BiteTrailTrip } from 'bite-tribe-creator/create-bite-trail-data-access';

/** A saved edit, and the replacement photo when one was picked (#2372). */
export interface BiteTrailEditSubmission {
  edit: BiteTrailEdit;
  image?: string;
}

/** The most matching Bites the form lists at once (issue #2330). */
export const MAX_SHOWN_RESULTS = 20;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'create-bite-trail-page',
  templateUrl: 'create-bite-trail.component.html',
  styleUrl: 'create-bite-trail.component.scss',
  imports: [
    PageComponent,
    IonContent,
    IonInput,
    IonTextarea,
    IonButton,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonText,
    IonModal,
    IonSelect,
    IonSelectOption,
    ReactiveFormsModule,
    CurrencySelectorComponent,
    ImageUploadComponent,
    IonIcon,
    BiteSequenceComponent,
    TranslocoPipe,
  ],
})
export class CreateBiteTrailComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly transloco = inject(TranslocoService);

  bites = input<Bite[]>([]);
  owner = input<PublicUser | undefined>();
  /**
   * The published trail being edited (GitHub issue #2372). Without one the
   * form creates a trail; with one it is prefilled from it and saves an edit,
   * which goes live as it is saved.
   */
  biteTrail = input<BiteTrail | undefined>();

  readonly isEdit = computed(() => !!this.biteTrail());

  /** The account's trips with Bites, for "Start from a trip" (issue #2396). */
  trips = input<BiteTrailTrip[]>([]);

  /** The trip the creator started from, shown as chosen in its select. */
  readonly startedFromTripId = signal<string | undefined>(undefined);

  /**
   * Starts the trail from a trip (issue #2396): its Bites, oldest first, in
   * place of any chosen so far, and its title as the name when none is typed
   * yet. Everything stays editable, and the trail is created as any other.
   */
  startFromTrip(tripId: string | undefined): void {
    const trip = this.trips().find((candidate) => candidate.id === tripId);

    if (!trip) {
      return;
    }

    this.startedFromTripId.set(trip.id);
    this.localSelectedBiteIds.set([...trip.biteIds]);

    if (!this.biteTrailFormGroup.controls.name.value.trim()) {
      this.biteTrailFormGroup.patchValue({ name: trip.title });
    }
  }

  readonly submitEdit = output<BiteTrailEditSubmission>();

  readonly submitTrail =
    output<
      Omit<
        BiteTrail,
        | 'id'
        | 'createdAt'
        | 'createdAtTimestamp'
        | 'updatedAt'
        | 'updatedAtTimestamp'
      >
    >();

  currencies = currencyCodes;

  /**
   * Where a creator posts Bites: the BiteTribe app, on QA the QA site
   * (issue #2330).
   */
  readonly biteTribeUrl = linkOrigin();

  localSelectedBiteIds = signal<string[]>([]);

  biteTrailFormGroup = this.formBuilder.nonNullable.group({
    name: ['', Validators.required],
    description: [''],
    location: [''],
    price: [0, [Validators.required, Validators.min(0)]],
    currency: ['EUR', Validators.required],
    image: [''],
    imagePath: [''],
  });

  private readonly formInvalid = toSignal(
    this.biteTrailFormGroup.valueChanges.pipe(
      map(() => !this.biteTrailFormGroup.valid),
    ),
    { initialValue: !this.biteTrailFormGroup.valid },
  );

  // A BiteTrail with no Bites is not a trail. The Bites used to be picked on
  // the organisation dashboard and arrive already selected, so the form alone
  // could decide this; they are picked here now, starting from none.
  isInvalid = computed(
    (): boolean =>
      this.formInvalid() || this.localSelectedBiteIds().length === 0,
  );

  currencyValueChanges = toSignal(
    this.biteTrailFormGroup.controls['currency'].valueChanges,
  );
  activeLang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang?.() || 'en',
  });

  selectedCurrencyName = computed(() => {
    this.currencyValueChanges();
    const activeLang = this.activeLang();
    const currencyCode = this.biteTrailFormGroup.controls['currency'].value;
    const currency = this.currencies.find((c) => c.code === currencyCode);
    return currency
      ? getLocalizedCurrencyName(currency.code, activeLang, currency.name)
      : undefined;
  });

  imagePathValue = toSignal(
    this.biteTrailFormGroup.valueChanges.pipe(
      map((formValue) => formValue.imagePath),
    ),
  );

  imageUrl = computed(() => {
    const imagePathValue = this.imagePathValue();

    return imagePathValue || undefined;
  });

  protected readonly fallbackPosition = signal<{
    latitude: number;
    longitude: number;
  } | null>(null);

  /**
   * The picked Bites in trail order. A Bite the account no longer has is not
   * shown, and keeps its place at the end on save.
   */
  selectedBites = computed((): Bite[] => {
    const bites = this.bites();

    return this.localSelectedBiteIds().flatMap((id) => {
      const bite = bites.find((candidate) => candidate.id === id);

      return bite ? [bite] : [];
    });
  });

  readonly selectedEntries = computed((): BiteSequenceEntry[] =>
    this.selectedBites().map((bite) => ({
      biteId: bite.id,
      name: bite.name,
      place: bite.place,
      imageUrl: bite.imagePath,
    })),
  );

  /** What the search box holds; the account's own Bites are filtered here. */
  readonly searchTerm = signal('');

  /**
   * The account's own Bites matching the search by name or place. A chosen
   * one stays listed, its Add disabled, as on a landing page (issue #2330).
   *
   * Nothing is listed before a term is typed: an account with hundreds of
   * Bites otherwise opens the form on a list hundreds of rows long (issue
   * #2330). All of them are loaded already, so the match stays local and
   * instant; a server search could not read fewer, as Firestore cannot match
   * part of a word.
   */
  private readonly matchingBites = computed((): Bite[] => {
    const term = this.searchTerm().trim().toLowerCase();

    return term
      ? this.bites().filter((bite) =>
          [bite.name, bite.place].some((text) =>
            text?.toLowerCase().includes(term),
          ),
        )
      : [];
  });

  /** The first {@link MAX_SHOWN_RESULTS} matches, the ones listed. */
  readonly searchResults = computed((): Bite[] =>
    this.matchingBites().slice(0, MAX_SHOWN_RESULTS),
  );

  /** More Bites match than are listed: the form asks for a narrower term. */
  readonly moreResults = computed(
    () => this.matchingBites().length > MAX_SHOWN_RESULTS,
  );

  readonly maxShownResults = MAX_SHOWN_RESULTS;

  constructor() {
    // Prefills once per trail. A later read of the same trail must not undo
    // what the creator has changed since.
    let prefilledId: string | undefined;

    effect(() => {
      const trail = this.biteTrail();

      if (!trail || trail.id === prefilledId) {
        return;
      }
      prefilledId = trail.id;

      this.biteTrailFormGroup.patchValue({
        name: trail.name ?? '',
        description: trail.description ?? '',
        location: trail.location ?? '',
        price: trail.price ?? 0,
        currency: trail.currency || 'EUR',
        image: '',
        imagePath: trail.imagePath ?? '',
      });
      this.localSelectedBiteIds.set([...(trail.biteIds ?? [])]);
    });
  }

  /**
   * Moves a picked Bite one place within the trail's sequence (GitHub issues
   * #2372, #2330). Only the shown Bites move; one the account no longer has
   * keeps its place at the end.
   */
  moveBite({ biteId, offset }: BiteSequenceMove): void {
    const shown = this.selectedBites().map((bite) => bite.id);
    const from = shown.indexOf(biteId);
    const to = from + offset;

    if (from < 0 || to < 0 || to >= shown.length) {
      return;
    }
    [shown[from], shown[to]] = [shown[to], shown[from]];
    const hidden = this.localSelectedBiteIds().filter(
      (id) => !shown.includes(id),
    );

    this.localSelectedBiteIds.set([...shown, ...hidden]);
  }

  addBite(bite: Bite): void {
    if (!this.localSelectedBiteIds().includes(bite.id)) {
      this.localSelectedBiteIds.set([...this.localSelectedBiteIds(), bite.id]);
    }
  }

  removeBite(biteId: string): void {
    this.localSelectedBiteIds.set(
      this.localSelectedBiteIds().filter((id) => id !== biteId),
    );
  }

  onCurrencySelected(currencyCode: string, modal: IonModal): void {
    this.biteTrailFormGroup.patchValue({ currency: currencyCode });
    modal.dismiss();
  }

  saveTrail(): void {
    if (this.isInvalid()) {
      return;
    }

    const owner = this.owner();
    const formValue = this.biteTrailFormGroup.getRawValue();
    // `ion-input` hands back what was typed as a string, whatever the
    // control's type says; the trail stores a number.
    const price = Number(formValue.price);

    if (this.isEdit()) {
      this.submitEdit.emit({
        edit: {
          name: formValue.name,
          description: formValue.description,
          location: formValue.location,
          price,
          currency: formValue.currency,
          biteIds: this.localSelectedBiteIds(),
        },
        ...(formValue.image ? { image: formValue.image } : {}),
      });

      return;
    }

    this.submitTrail.emit({
      ownerId: owner?.userId ?? '',
      ownerName: owner?.displayName ?? '',
      ownerImagePath: owner?.photoUrl ?? '',
      name: formValue.name,
      description: formValue.description,
      location: formValue.location,
      price,
      currency: formValue.currency,
      image: formValue.image,
      imagePath: formValue.imagePath,
      biteIds: this.localSelectedBiteIds(),
    });
  }

  resetImagePath(): void {
    this.biteTrailFormGroup.get('imagePath')?.reset();
  }
}
