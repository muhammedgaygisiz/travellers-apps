import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef, Injectable } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular/standalone';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import { of } from 'rxjs';
import { PublicUser } from 'model';
import type { VendorShareChange } from '../profile.component';
import { getIonicConfig } from 'utils';
import { HapticsService } from 'haptics';
import { ProfileComponent } from '../profile.component';

/** Copied from `en.json`. */
const TRANSLATIONS: Translation = {
  'vendor-sharing-card-title': 'Your mobile vendor',
};

@Injectable()
class CardTranslocoLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of(TRANSLATIONS);
  }
}

const ME: PublicUser = {
  userId: 'me',
  public: false,
  displayName: 'Me',
  email: '',
  photoUrl: '',
};

/**
 * The "Your mobile vendor" cards on the own profile (GitHub issue #2345).
 */
describe(`${ProfileComponent.name} mobile vendor cards`, () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let component: ProfileComponent;
  let componentRef: ComponentRef<ProfileComponent>;
  const VENDORS = [
    { id: 'cart-1', name: 'Bánh Mì Cart' },
    { id: 'truck-2', name: 'Taco Truck' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        provideTransloco({
          config: {
            availableLangs: ['en'],
            defaultLang: 'en',
            fallbackLang: 'en',
          },
          loader: CardTranslocoLoader,
        }),
        {
          provide: HapticsService,
          useValue: { warning: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    });

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('userId', 'me');
  });

  const render = (user: PublicUser): void => {
    componentRef.setInput('user', user);
    componentRef.setInput('mobileVendors', VENDORS);
    componentRef.setInput('sharingVendorId', 'truck-2');
    componentRef.setInput('vendorSharingProblem', {
      restaurantId: 'cart-1',
      reason: 'no-fix',
    });
    fixture.detectChanges();
  };

  const cards = (): HTMLElement[] => [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      'vendor-sharing-card',
    ),
  ];

  it('shows a card for each held mobile vendor on the own profile', () => {
    render(ME);

    expect(cards().map((card) => card.textContent)).toEqual([
      expect.stringContaining('Bánh Mì Cart'),
      expect.stringContaining('Taco Truck'),
    ]);
  });

  it('gives each card its own state and problem', () => {
    render(ME);

    expect(component.problemFor('cart-1')).toBe('no-fix');
    expect(component.problemFor('truck-2')).toBeUndefined();
    expect(cards()[1].querySelector('.vendor-sharing-card--on')).not.toBeNull();
  });

  it("shows no card on another account's profile", () => {
    render({ ...ME, userId: 'someone-else' });

    expect(cards()).toEqual([]);
  });

  it('passes on a flip with its vendor', () => {
    const changes: VendorShareChange[] = [];
    component.vendorShareChange.subscribe((change) => changes.push(change));
    render(ME);

    cards()[0]
      .querySelector('ion-toggle')
      ?.dispatchEvent(
        new CustomEvent('ionChange', { detail: { checked: true } }),
      );

    expect(changes).toEqual([{ vendor: VENDORS[0], share: true }]);
  });
});
