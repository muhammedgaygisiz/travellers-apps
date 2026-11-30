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
  IonCheckbox,
  IonContent,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonReorder,
  IonReorderGroup,
  IonText,
  IonTextarea,
  IonThumbnail,
} from '@ionic/angular/standalone';
import type { ItemReorderEventDetail } from '@ionic/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Bite, BiteTrail, BiteTrailEdit, PublicUser } from 'model';
import { CurrencySelectorComponent } from 'currency-selector';
import { currencyCodes, getLocalizedCurrencyName, linkOrigin } from 'utils';
import { ImageUploadComponent } from 'image-upload';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

/** A saved edit, and the replacement photo when one was picked (#2372). */
export interface BiteTrailEditSubmission {
  edit: BiteTrailEdit;
  image?: string;
}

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
    IonList,
    IonItem,
    IonLabel,
    IonCheckbox,
    IonText,
    IonModal,
    ReactiveFormsModule,
    CurrencySelectorComponent,
    ImageUploadComponent,
    IonIcon,
    IonReorderGroup,
    IonReorder,
    IonThumbnail,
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

  displayedBites = computed(() => this.bites());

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
   * The picked Bites in trail order, for the reorder list. A Bite the account
   * no longer has is not shown, and keeps its place at the end on save.
   */
  selectedBites = computed((): Bite[] => {
    const bites = this.bites();

    return this.localSelectedBiteIds().flatMap((id) => {
      const bite = bites.find((candidate) => candidate.id === id);

      return bite ? [bite] : [];
    });
  });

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

  /** Moves a picked Bite within the trail's sequence (GitHub issue #2372). */
  reorderBites(event: CustomEvent<ItemReorderEventDetail>): void {
    const shown = this.selectedBites().map((bite) => bite.id);
    const reordered = event.detail.complete(shown) as string[];
    const hidden = this.localSelectedBiteIds().filter(
      (id) => !shown.includes(id),
    );

    this.localSelectedBiteIds.set([...reordered, ...hidden]);
  }

  isBiteSelected(bite: Bite): boolean {
    return this.localSelectedBiteIds().includes(bite.id);
  }

  toggleBite(bite: Bite): void {
    const currentIds = this.localSelectedBiteIds();
    const index = currentIds.indexOf(bite.id);
    if (index > -1) {
      this.localSelectedBiteIds.set(currentIds.filter((id) => id !== bite.id));
    } else {
      this.localSelectedBiteIds.set([...currentIds, bite.id]);
    }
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
