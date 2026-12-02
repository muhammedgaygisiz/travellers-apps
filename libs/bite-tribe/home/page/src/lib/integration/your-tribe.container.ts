import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { TranslocoPipe } from '@jsverse/transloco';
import { YourTribeService } from 'bite-tribe/store';
import type { FollowSuggestion } from 'model';
import { PATH } from 'utils';
import { BiteTribeHomeComponent } from '../components/page/home.component';
import { HomeService } from './home.service';

/**
 * The Bites of everyone the member follows, nearest first unless they sort
 * otherwise (GitHub issue #2387, epic #2384). A page of its own beside the
 * home feed, which stays everyone's.
 *
 * A member whose tribe has no Bites is offered people to follow instead of an
 * empty list, with a line saying why the page is empty.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bt-home
      class="ion-page"
      [title]="'your-tribe' | transloco"
      [titleCount]="tribe.bites().length"
      [bites]="tribe.bites()"
      [userId]="service.userId()"
      [isAuthenticated]="service.isAuthenticated()"
      [showHeaderMenu]="false"
      [showFooter]="false"
      [showAddButton]="false"
      [enableBackButton]="true"
      [showSpinner]="true"
      [isBitesLoading]="tribe.isLoading()"
      [hasErrorLoadingBites]="tribe.failed()"
      [hasErrorLoadingGpsPosition]="service.hasErrorLoadingGpsPosition()"
      [locationPermissionState]="service.locationPermissionState()"
      [sorting]="tribe.sorting()"
      [showFilters]="false"
      [showMap]="true"
      emptyMessageKey="your-tribe-empty"
      [followSuggestions]="suggestions()"
      [followSuggestionsPending]="service.followSuggestionsPending()"
      [followSuggestionsLoading]="suggestionsLoading()"
      [followSuggestionsDismissible]="false"
      enableImageRetry
      (retryImageUpload)="service.retryBiteImageUpload($event)"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
      (menuNavigate)="service.onMenuNavigate($event)"
      (sortingChange)="tribe.setSorting($event)"
      (openMapView)="service.openMapView(mapPage)"
      (refresh)="tribe.reload()"
      (closeGpsError)="service.closeGpsError()"
      (enableLocation)="service.enableLocation()"
      (rateNowClick)="service.rateNowClicked($event)"
      (followSuggestion)="follow($event)"
      (followSuggestionsShown)="
        service.trackFollowSuggestionsShown($event, 'your-tribe')
      "
      (suggestionClick)="service.openSuggestedProfile($event)"
    />
  `,
  imports: [BiteTribeHomeComponent, TranslocoPipe],
})
export class YourTribeContainer {
  protected readonly service = inject(HomeService);
  protected readonly tribe = inject(YourTribeService);

  protected readonly mapPage = PATH.YOUR_TRIBE;

  /** People to follow, only while the tribe has nothing to show. */
  protected readonly suggestions = computed<FollowSuggestion[]>(() =>
    this.tribe.isEmpty() ? this.service.followSuggestionsList() : [],
  );

  protected readonly suggestionsLoading = computed(
    () => this.tribe.isEmpty() && this.service.followSuggestionsLoading(),
  );

  /** Suggestions are read once the page turns out empty, and not before. */
  private readonly requestSuggestions = effect(() => {
    if (this.tribe.isEmpty()) {
      this.service.requestFollowSuggestions();
    }
  });

  /**
   * The timeline is read again on every visit, so a follow or unfollow made
   * on a profile shows on return. The first visit's read is already running.
   */
  ionViewWillEnter(): void {
    this.tribe.reload();
  }

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({ screenName: 'Your Tribe' });
  }

  /**
   * The new follow's Bites reach the timeline through `backfillTimelineOnFollow`,
   * moments after the follow is written. The page reads again at once for
   * whatever has landed; pulling to refresh brings the rest.
   */
  protected async follow(suggestion: FollowSuggestion): Promise<void> {
    if (await this.service.followSuggestion(suggestion, 'your-tribe')) {
      this.tribe.reload();
    }
  }
}
