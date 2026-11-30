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

  describe('isBiteSelected', () => {
    it('should return true when bite id is in localSelectedBiteIds', () => {
      const bite: Bite = {
        id: 'bite-1',
        name: 'Pasta',
        image: '',
        place: 'Restaurant A',
        price: 12,
        position: { latitude: 0, longitude: 0 },
      };

      component.localSelectedBiteIds.set(['bite-1']);

      expect(component.isBiteSelected(bite)).toBe(true);
    });

    it('should return false when bite id is not in localSelectedBiteIds', () => {
      const bite: Bite = {
        id: 'bite-2',
        name: 'Pizza',
        image: '',
        place: 'Restaurant B',
        price: 10,
        position: { latitude: 0, longitude: 0 },
      };

      component.localSelectedBiteIds.set(['bite-1']);

      expect(component.isBiteSelected(bite)).toBe(false);
    });
  });

  describe('toggleBite', () => {
    it('should add bite id when not already selected', () => {
      const bite: Bite = {
        id: 'bite-1',
        name: 'Pasta',
        image: '',
        place: 'Restaurant A',
        price: 12,
        position: { latitude: 0, longitude: 0 },
      };

      component.localSelectedBiteIds.set([]);
      component.toggleBite(bite);

      expect(component.localSelectedBiteIds()).toContain('bite-1');
    });

    it('should remove bite id when already selected', () => {
      const bite: Bite = {
        id: 'bite-1',
        name: 'Pasta',
        image: '',
        place: 'Restaurant A',
        price: 12,
        position: { latitude: 0, longitude: 0 },
      };

      component.localSelectedBiteIds.set(['bite-1']);
      component.toggleBite(bite);

      expect(component.localSelectedBiteIds()).not.toContain('bite-1');
    });
  });

  describe('bites input', () => {
    it('should display the bites it is given without preselecting any', () => {
      const bites: Bite[] = [
        {
          id: 'bite-1',
          name: 'Pasta',
          image: '',
          place: 'Restaurant A',
          price: 12,
          position: { latitude: 0, longitude: 0 },
        },
        {
          id: 'bite-2',
          name: 'Pizza',
          image: '',
          place: 'Restaurant B',
          price: 10,
          position: { latitude: 0, longitude: 0 },
        },
      ];

      compRef.setInput('bites', bites);
      fixture.detectChanges();

      expect(component.displayedBites()).toEqual(bites);
      expect(component.localSelectedBiteIds()).toEqual([]);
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

    it('shows each Bite with its place', () => {
      compRef.setInput('bites', [
        {
          id: 'bite-1',
          name: 'Pasta',
          image: '',
          imagePath: 'https://example.test/pasta.jpg',
          place: 'Trattoria Roma',
          price: 12,
          position: { latitude: 0, longitude: 0 },
        } as Bite,
      ]);
      fixture.detectChanges();

      expect(byTestId('bite-trail-bite')?.textContent).toContain('Pasta');
      expect(byTestId('bite-trail-bite-place')?.textContent).toContain(
        'Trattoria Roma',
      );
      expect(
        byTestId('bite-trail-bite')?.querySelector('img')?.getAttribute('src'),
      ).toBe('https://example.test/pasta.jpg');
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

    it('reorders the picked Bites, keeping one it cannot show at the end', () => {
      editTrail({ ...trail, biteIds: ['bite-a', 'gone', 'bite-b', 'bite-c'] });

      expect(component.selectedBites().map(({ id }) => id)).toEqual([
        'bite-a',
        'bite-b',
        'bite-c',
      ]);

      component.reorderBites({
        detail: {
          from: 2,
          to: 0,
          complete: (items: string[]) => [items[2], items[0], items[1]],
        },
      } as unknown as CustomEvent);

      expect(component.localSelectedBiteIds()).toEqual([
        'bite-c',
        'bite-a',
        'bite-b',
        'gone',
      ]);
    });

    it('shows the order only once there is more than one Bite to order', () => {
      const order = (): HTMLElement | null =>
        fixture.nativeElement.querySelector('[data-testid="bite-trail-order"]');

      editTrail({ ...trail, biteIds: ['bite-a'] });
      expect(order()).toBeNull();

      component.localSelectedBiteIds.set(['bite-a', 'bite-b']);
      fixture.detectChanges();
      expect(order()).not.toBeNull();
    });
  });
});
