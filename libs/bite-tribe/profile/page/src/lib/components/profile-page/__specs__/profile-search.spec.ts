import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef, Injectable } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import { of } from 'rxjs';
import { Bite, PublicUser } from 'model';
import { getIonicConfig } from 'utils';
import { HapticsService } from 'haptics';
import { ProfileComponent } from '../profile.component';
import type { Mock } from 'vitest';

/** Copied from `en.json`. */
const TRANSLATIONS: Translation = {
  bites: 'Bites',
  'search-bites': 'Search bites',
  'close-search': 'Close search',
  'bites-search-count': '{{count}} of {{total}}',
  'no-bites-match-search': 'No bites match “{{term}}”.',
  'clear-search': 'Clear search',
};

@Injectable()
class SearchTranslocoLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of(TRANSLATIONS);
  }
}

const OTHER_USER: PublicUser = {
  userId: 'other',
  public: true,
  displayName: 'Alice',
  email: '',
  photoUrl: '',
};

const bite = (id: string, name: string, place: string): Bite =>
  ({ id, name, place }) as Bite;

const BITES: Bite[] = [
  bite('1', 'Pizza margherita', 'Da Michele'),
  bite('2', 'Diavola', 'Pizzeria Bern'),
  bite('3', 'Rösti', 'Café Fédéral'),
];

/** GitHub issue #2424. */
describe(`${ProfileComponent.name} Bite search`, () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let component: ProfileComponent;
  let componentRef: ComponentRef<ProfileComponent>;
  let scrollIntoView: Mock;

  beforeEach(() => {
    // jsdom does not lay out, so it has no scrollIntoView.
    scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        provideTransloco({
          config: {
            availableLangs: ['en'],
            defaultLang: 'en',
            fallbackLang: 'en',
          },
          loader: SearchTranslocoLoader,
        }),
        { provide: HapticsService, useValue: { warning: vi.fn() } },
      ],
    });

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;

    componentRef.setInput('user', OTHER_USER);
    componentRef.setInput('userId', 'me');
    componentRef.setInput('bites', BITES);
    fixture.detectChanges();
  });

  const query = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(
      `[data-testid="${testId}"]`,
    );

  const shownBiteIds = (): string[] =>
    component.displayedBites().map(({ id }) => id);

  const type = (term: string): void => {
    component.onSearchInput({ target: { value: term } } as unknown as Event);
    fixture.detectChanges();
  };

  const openFromMenu = (): void => {
    component.openProfileActionsMenu(new Event('click'));
    component.chooseSearchFromMenu();
    component.handleProfileActionsMenuDismiss();
    fixture.detectChanges();
  };

  it('offers the search on somebody else’s public profile', () => {
    expect(component.canSearchBites()).toBe(true);
  });

  it('offers it on the signed-in user’s own profile, as the menu’s only item', () => {
    componentRef.setInput('userId', OTHER_USER.userId);
    fixture.detectChanges();

    expect(component.canSearchBites()).toBe(true);
    expect(component.showProfileActionsMenu()).toBe(true);
    expect(component.canReport()).toBe(false);
    expect(component.canBlock()).toBe(false);
  });

  it('offers it on the own profile while it is private', () => {
    componentRef.setInput('user', { ...OTHER_USER, public: false });
    componentRef.setInput('userId', OTHER_USER.userId);
    fixture.detectChanges();

    expect(component.canSearchBites()).toBe(true);
  });

  it('does not offer it on a blocked profile', () => {
    componentRef.setInput('isBlocked', true);
    fixture.detectChanges();

    expect(component.canSearchBites()).toBe(false);
  });

  it('does not offer it on a private profile whose Bites are withheld', () => {
    componentRef.setInput('user', { ...OTHER_USER, public: false });
    fixture.detectChanges();

    expect(component.canSearchBites()).toBe(false);
  });

  it('opens the search in place of the heading once the menu has closed', () => {
    component.openProfileActionsMenu(new Event('click'));
    component.chooseSearchFromMenu();

    expect(component.isSearchVisible()).toBe(false);

    component.handleProfileActionsMenuDismiss();
    fixture.detectChanges();

    expect(component.isSearchVisible()).toBe(true);
    expect(query('profile-bites-search')).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    expect(component.isReportDialogOpen()).toBe(false);
    expect(component.isBlockConfirmationOpen()).toBe(false);
  });

  it('shows only the Bites whose dish or restaurant matches', () => {
    openFromMenu();
    type('pizza');

    expect(shownBiteIds()).toEqual(['1', '2']);
    expect(query('profile-search-count')?.textContent).toContain('2 of 3');
  });

  it('matches ignoring accents, as My Bites does', () => {
    openFromMenu();
    type('rosti');

    expect(shownBiteIds()).toEqual(['3']);
  });

  it('offers to clear a search that finds nothing, keeping it open', () => {
    openFromMenu();
    type('ramen');

    expect(shownBiteIds()).toEqual([]);
    expect(query('empty-search-message')?.textContent).toContain('ramen');

    query('clear-search')?.click();
    fixture.detectChanges();

    expect(component.isSearchVisible()).toBe(true);
    expect(shownBiteIds()).toEqual(['1', '2', '3']);
  });

  it('closes the search and shows every Bite again', () => {
    openFromMenu();
    type('pizza');

    query('profile-search-close')?.click();
    fixture.detectChanges();

    expect(component.isSearchVisible()).toBe(false);
    expect(component.searchTerm()).toBe('');
    expect(shownBiteIds()).toEqual(['1', '2', '3']);
    expect(query('profile-bites-search')).toBeNull();
  });

  it('starts paging from the first page again when the term changes', () => {
    component.currentPage.set(3);
    type('pizza');

    expect(component.currentPage()).toBe(1);
  });
});
