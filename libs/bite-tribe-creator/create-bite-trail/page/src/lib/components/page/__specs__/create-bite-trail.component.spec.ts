import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CreateBiteTrailComponent } from '../create-bite-trail.component';
import { IonModal, provideIonicAngular } from '@ionic/angular/standalone';
import { Bite, BiteTrail, PublicUser } from 'model';
import { ComponentRef } from '@angular/core';
import { addNecessaryIcons } from 'utils';
import { of } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';

jest.mock('@capacitor-firebase/firestore');

jest.mock('@capacitor/camera');
jest.mock('image-compression', () => ({
  compressFile: jest.fn(),
  compressPhoto: jest.fn(),
}));

addNecessaryIcons();

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  getActiveLang: jest.fn(() => 'en'),
  config: {
    reRenderOnLangChange: jest.fn(),
  },
  langChanges$: of(),
};

describe('CreateBiteTrailComponent', () => {
  let component: CreateBiteTrailComponent;
  let compRef: ComponentRef<CreateBiteTrailComponent>;
  let fixture: ComponentFixture<CreateBiteTrailComponent>;

  beforeEach(() => {
    MockTranslocoService.getActiveLang.mockReturnValue('en');
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });

    fixture = TestBed.createComponent(CreateBiteTrailComponent);
    component = fixture.componentInstance;
    compRef = fixture.componentRef;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('choosing Bites (issue #2330)', () => {
    const bite = (id: string, name: string, place: string): Bite => ({
      id,
      name,
      image: '',
      place,
      price: 0,
      position: { latitude: 0, longitude: 0 },
    });

    const bites = [
      bite('bite-1', 'Pasta', 'Trattoria Roma'),
      bite('bite-2', 'Pizza', 'Da Michele'),
    ];

    beforeEach(() => {
      compRef.setInput('bites', bites);
      fixture.detectChanges();
    });

    it('lists no Bite and chooses none before a term is typed', () => {
      expect(component.searchResults()).toEqual([]);
      expect(component.moreResults()).toBe(false);
      expect(component.localSelectedBiteIds()).toEqual([]);
    });

    it('lists at most 20 matches and says when more match', () => {
      const many = Array.from({ length: 21 }, (_, index) =>
        bite(`pizza-${index}`, `Pizza ${index}`, 'Da Michele'),
      );
      compRef.setInput('bites', many);
      component.searchTerm.set('pizza');

      expect(component.searchResults()).toEqual(many.slice(0, 20));
      expect(component.moreResults()).toBe(true);

      component.searchTerm.set('pizza 2');

      expect(component.searchResults().map(({ id }) => id)).toEqual([
        'pizza-2',
        'pizza-20',
      ]);
      expect(component.moreResults()).toBe(false);
    });

    it('filters the account’s Bites by name or place', () => {
      component.searchTerm.set(' michele ');
      expect(component.searchResults().map(({ id }) => id)).toEqual(['bite-2']);

      component.searchTerm.set('PASTA');
      expect(component.searchResults().map(({ id }) => id)).toEqual(['bite-1']);
    });

    it('adds a Bite once, at the end, and removes it again', () => {
      component.addBite(bites[1]);
      component.addBite(bites[0]);
      component.addBite(bites[1]);

      expect(component.localSelectedBiteIds()).toEqual(['bite-2', 'bite-1']);

      component.removeBite('bite-2');

      expect(component.localSelectedBiteIds()).toEqual(['bite-1']);
    });

    it('lists the chosen Bites in order with their place and photo', () => {
      compRef.setInput('bites', [
        { ...bites[0], imagePath: 'https://example.test/pasta.jpg' },
        bites[1],
      ]);
      component.localSelectedBiteIds.set(['bite-2', 'bite-1']);

      expect(component.selectedEntries()).toEqual([
        {
          biteId: 'bite-2',
          name: 'Pizza',
          place: 'Da Michele',
          imageUrl: undefined,
        },
        {
          biteId: 'bite-1',
          name: 'Pasta',
          place: 'Trattoria Roma',
          imageUrl: 'https://example.test/pasta.jpg',
        },
      ]);
    });
  });

  describe('starting from a trip (issue #2396)', () => {
    const trips = [
      {
        id: 'sea',
        title: 'Southeast Asia',
        startDate: '2026-01-02',
        biteIds: ['b1', 'b2'],
      },
      { id: 'italy', title: 'Italy', startDate: '2026-04-03', biteIds: ['b3'] },
    ];
    const select = (): HTMLElement | null =>
      fixture.nativeElement.querySelector(
        '[data-testid="bite-trail-start-from-trip"]',
      );

    beforeEach(() => {
      compRef.setInput('trips', trips);
      fixture.detectChanges();
    });

    it('offers the trips on a new trail only', () => {
      expect(select()).not.toBeNull();

      compRef.setInput('biteTrail', {
        id: 't',
        name: 'x',
        biteIds: [],
      } as never);
      fixture.detectChanges();

      expect(select()).toBeNull();
    });

    it("chooses the trip's Bites in its order and names the trail after it", () => {
      component.startFromTrip('sea');

      expect(component.localSelectedBiteIds()).toEqual(['b1', 'b2']);
      expect(component.biteTrailFormGroup.controls.name.value).toBe(
        'Southeast Asia',
      );
      expect(component.startedFromTripId()).toBe('sea');
    });

    it('keeps a typed name, replaces the Bites, and ignores an unknown trip', () => {
      component.biteTrailFormGroup.patchValue({ name: 'My own name' });
      component.startFromTrip('sea');
      component.startFromTrip('italy');
      component.startFromTrip('nope');

      expect(component.localSelectedBiteIds()).toEqual(['b3']);
      expect(component.biteTrailFormGroup.controls.name.value).toBe(
        'My own name',
      );
    });
  });

  describe('isInvalid', () => {
    it('should stay invalid while no Bite is selected', () => {
      component.biteTrailFormGroup.patchValue({ name: 'My Trail' });

      expect(component.isInvalid()).toBe(true);
    });

    it('should become valid once the form is filled and a Bite is selected', () => {
      component.biteTrailFormGroup.patchValue({ name: 'My Trail' });
      component.localSelectedBiteIds.set(['bite-1']);

      expect(component.isInvalid()).toBe(false);
    });
  });

  describe('onCurrencySelected', () => {
    it('should update the currency form control and dismiss the modal', () => {
      const modal = {
        dismiss: jest.fn(),
      } as unknown as IonModal;

      component.onCurrencySelected('USD', modal);

      expect(component.biteTrailFormGroup.get('currency')?.value).toBe('USD');
      expect(modal.dismiss).toHaveBeenCalled();
    });
  });

  describe('selectedCurrencyName', () => {
    it('should return the localized selected currency name', () => {
      MockTranslocoService.getActiveLang.mockReturnValue('de');
      fixture = TestBed.createComponent(CreateBiteTrailComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      component.biteTrailFormGroup.controls['currency'].patchValue('USD');

      expect(component.selectedCurrencyName()).toBe('US-Dollar');
    });
  });

  describe('saveTrail', () => {
    it('should not emit submitTrail if the form is invalid', () => {
      const submitTrailSpy = jest.fn();
      component.submitTrail.subscribe(submitTrailSpy);

      component.saveTrail();

      expect(submitTrailSpy).not.toHaveBeenCalled();
    });

    it('should emit submitTrail with correct owner data when form is valid', () => {
      const owner: PublicUser = {
        userId: 'user-1',
        displayName: 'Mo',
        email: 'mo@example.com',
        photoUrl: 'photo.jpg',
      };

      compRef.setInput('owner', owner);
      fixture.detectChanges();

      component.biteTrailFormGroup.patchValue({ name: 'My Trail' });
      component.localSelectedBiteIds.set(['bite-1']);

      const submitTrailSpy = jest.fn();
      component.submitTrail.subscribe(submitTrailSpy);

      component.saveTrail();

      expect(submitTrailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: 'user-1',
          ownerName: 'Mo',
          ownerImagePath: 'photo.jpg',
          name: 'My Trail',
          biteIds: ['bite-1'],
        }),
      );
    });

    it('should emit empty owner fields while the owner has not loaded', () => {
      component.biteTrailFormGroup.patchValue({ name: 'My Trail' });
      component.localSelectedBiteIds.set(['bite-1']);

      const submitTrailSpy = jest.fn();
      component.submitTrail.subscribe(submitTrailSpy);

      component.saveTrail();

      expect(submitTrailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: '',
          ownerName: '',
          ownerImagePath: '',
        }),
      );
    });
  });

  describe('resetImagePath', () => {
    it('should reset the imagePath form control', () => {
      component.biteTrailFormGroup
        .get('imagePath')
        ?.setValue('path/to/image.jpg');
      component.resetImagePath();
      expect(component.biteTrailFormGroup.get('imagePath')?.value).toEqual('');
    });
  });

  describe('the Bites to pick from (issue #2330)', () => {
    const byTestId = (id: string): HTMLElement | null =>
      fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

    it('shows the shared ordered Bite list while the account has Bites', () => {
      compRef.setInput('bites', [
        {
          id: 'bite-1',
          name: 'Pasta',
          image: '',
          place: 'Trattoria Roma',
          price: 12,
          position: { latitude: 0, longitude: 0 },
        } as Bite,
      ]);
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('bite-sequence'),
      ).not.toBeNull();
      expect(byTestId('bite-trail-no-bites')).toBeNull();
    });

    it('sends an account with no Bites to the BiteTribe app for some', () => {
      compRef.setInput('bites', []);
      fixture.detectChanges();

      expect(byTestId('bite-trail-no-bites')).not.toBeNull();
      expect(
        (byTestId('bite-trail-open-bitetribe') as { href?: string } | null)
          ?.href,
      ).toBe('https://bitetribe.app');
      expect(component.isInvalid()).toBe(true);
    });
  });

  describe('editing a published trail (issue #2372)', () => {
    const bite = (id: string): Bite =>
      ({
        id,
        name: `Bite ${id}`,
        image: '',
        place: '',
        price: 0,
        position: { latitude: 0, longitude: 0 },
      }) as Bite;

    const trail: BiteTrail = {
      id: 'trail-1',
      ownerId: 'user-1',
      ownerName: 'Mo',
      ownerImagePath: '',
      name: 'Munich Trail',
      description: 'Pretzels first',
      location: 'Munich',
      price: 5,
      currency: 'CHF',
      imagePath: 'https://example.test/trail.jpg',
      imageStatus: 'uploaded',
      biteIds: ['bite-a', 'bite-b', 'bite-c'],
    };

    const editTrail = (value: BiteTrail = trail): void => {
      compRef.setInput('bites', [
        bite('bite-a'),
        bite('bite-b'),
        bite('bite-c'),
      ]);
      compRef.setInput('biteTrail', value);
      fixture.detectChanges();
    };

    it('prefills the form and the Bites, in order, from the trail', () => {
      editTrail();

      expect(component.isEdit()).toBe(true);
      expect(component.biteTrailFormGroup.getRawValue()).toEqual(
        expect.objectContaining({
          name: 'Munich Trail',
          description: 'Pretzels first',
          location: 'Munich',
          price: 5,
          currency: 'CHF',
          image: '',
          imagePath: 'https://example.test/trail.jpg',
        }),
      );
      expect(component.localSelectedBiteIds()).toEqual([
        'bite-a',
        'bite-b',
        'bite-c',
      ]);
    });

    it('keeps the creator’s changes when the same trail is read again', () => {
      editTrail();
      component.biteTrailFormGroup.patchValue({ name: 'Renamed' });

      editTrail({ ...trail });

      expect(component.biteTrailFormGroup.controls.name.value).toBe('Renamed');
    });

    it('emits every editable field, and no photo when none was picked', () => {
      editTrail();
      const submitTrail = jest.fn();
      const submitEdit = jest.fn();
      component.submitTrail.subscribe(submitTrail);
      component.submitEdit.subscribe(submitEdit);

      // What `ion-input` hands the control once the price is typed.
      component.biteTrailFormGroup.patchValue({
        name: 'Renamed',
        price: '7' as unknown as number,
      });
      component.saveTrail();

      expect(submitTrail).not.toHaveBeenCalled();
      expect(submitEdit).toHaveBeenCalledWith({
        edit: {
          name: 'Renamed',
          description: 'Pretzels first',
          location: 'Munich',
          price: 7,
          currency: 'CHF',
          biteIds: ['bite-a', 'bite-b', 'bite-c'],
        },
      });
    });

    it('emits a picked replacement photo with the edit', () => {
      editTrail();
      const submitEdit = jest.fn();
      component.submitEdit.subscribe(submitEdit);

      component.biteTrailFormGroup.patchValue({
        image: 'data:image/png;base64,abc',
      });
      component.saveTrail();

      expect(submitEdit).toHaveBeenCalledWith(
        expect.objectContaining({ image: 'data:image/png;base64,abc' }),
      );
    });

    it('emits nothing once every Bite has been removed', () => {
      editTrail();
      const submitEdit = jest.fn();
      component.submitEdit.subscribe(submitEdit);

      component.localSelectedBiteIds.set([]);
      component.saveTrail();

      expect(submitEdit).not.toHaveBeenCalled();
    });

    it('moves a picked Bite one place, keeping one it cannot show at the end', () => {
      editTrail({ ...trail, biteIds: ['bite-a', 'gone', 'bite-b', 'bite-c'] });

      expect(component.selectedBites().map(({ id }) => id)).toEqual([
        'bite-a',
        'bite-b',
        'bite-c',
      ]);

      component.moveBite({ biteId: 'bite-c', offset: -1 });

      expect(component.localSelectedBiteIds()).toEqual([
        'bite-a',
        'bite-c',
        'bite-b',
        'gone',
      ]);
    });

    it('does not move the first Bite up or the last one down', () => {
      editTrail();

      component.moveBite({ biteId: 'bite-a', offset: -1 });
      component.moveBite({ biteId: 'bite-c', offset: 1 });
      component.moveBite({ biteId: 'unknown', offset: 1 });

      expect(component.localSelectedBiteIds()).toEqual([
        'bite-a',
        'bite-b',
        'bite-c',
      ]);
    });
  });
});
