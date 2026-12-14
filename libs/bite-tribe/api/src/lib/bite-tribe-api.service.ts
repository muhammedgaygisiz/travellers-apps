import { inject, Injectable } from '@angular/core';
import { ReviewApiService } from './review-api/review-api.service';
import { RestaurantApiService } from './restaurant-api/restaurant-api.service';
import {
  Address,
  Bite,
  BiteReportReason,
  MenuItemStats,
  BiteTrail,
  BiteTrailEdit,
  Bucketlist,
  CreateAndSaveToBucketListParams,
  Spot,
  CreateAndUploadImageCallbackParams,
  CreateBucketListFromBiteTrailParams,
  DaySchedule,
  DietaryLabelTallies,
  DietaryOwnVotes,
  FolderPhotoVerdict,
  Geopoint,
  GooglePlace,
  isBiteVisibleTo,
  Like,
  Link,
  LinkBiteToMenuItemRequest,
  LinkBiteToMenuItemResult,
  DismissUnlinkedBiteResult,
  LinkBiteToRestaurantResult,
  UnlinkedBite,
  UnlinkedBiteRequest,
  Menu,
  PlaceDetails,
  PublicUser,
  RemoveBiteFromBucketlistParams,
  ReportBiteResult,
  ReportReviewResult,
  ReportUserResult,
  RequestFollowResult,
  Restaurant,
  RestaurantCategory,
  RestaurantCurrentPosition,
  RestaurantDietaryStatement,
  Review,
  SaveToBucketListParams,
  PublicMenuResult,
  RequestDietaryLabelRestorationRequest,
  RequestDietaryLabelRestorationResult,
  SaveMenuDietaryLabelsRequest,
  SaveMenuDietaryLabelsResult,
  Settings,
  TableOrderingSettings,
  TimelineBite,
  UserReportReason,
  VoteDietaryLabelRequest,
  VoteDietaryLabelResult,
  ReviewReportReason,
  WeekRange,
  WeeklyBites,
  WithdrawFollowRequestResult,
} from 'model';
import { loadRestaurantsNear } from './restaurant-api/utils/load-restaurants-near';
import { loadMobileVendorsNear } from './restaurant-api/utils/load-mobile-vendors-near';
import { loadMobileVendorsHeldBy } from './restaurant-api/utils/load-mobile-vendors-held-by';
import {
  followRestaurant,
  isFollowingRestaurant,
  unfollowRestaurant,
} from './restaurant-api/utils/restaurant-follow';
import { MenuApiService } from './menu-api/menu-api.service';
import { LikeApiService } from './like-api/like-api.service';
import { BucketlistApiService } from './bucketlist-api/bucketlist-api.service';
import { ClaimFirstBiteResult, ProfileApiService } from './profile-api.service';
import { BiteApiService } from './bite-api/bite-api.service';
import { SettingsApiService } from './settings-api/settings-api.service';
import {
  AccountApiService,
  type DeleteOwnAccountResult,
} from './account-api/account-api.service';
import { ExchangeRatesApiService } from './exchange-rates-api.service';
import { BiteTrailApiService } from './bite-trail-api/bite-trail-api.service';
import { LeaderboardApiService } from './leaderboard-api/leaderboard-api.service';
import { DietaryVoteApiService } from './dietary-vote-api/dietary-vote-api.service';
import type { LocalImageFile } from './utils/local-image-file';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class BiteTribeApiService {
  private readonly biteApiService = inject(BiteApiService);
  private readonly likeApiService = inject(LikeApiService);
  private readonly reviewApiService = inject(ReviewApiService);
  private readonly restaurantApiService = inject(RestaurantApiService);
  private readonly menuApiService = inject(MenuApiService);
  private readonly bucketlistApiService = inject(BucketlistApiService);
  private readonly profileApiService = inject(ProfileApiService);
  private readonly settingsApiService = inject(SettingsApiService);
  private readonly accountApiService = inject(AccountApiService);
  private readonly exchangeRatesApiService = inject(ExchangeRatesApiService);
  private readonly biteTrailApiService = inject(BiteTrailApiService);
  private readonly leaderboardApiService = inject(LeaderboardApiService);
  private readonly dietaryVoteApiService = inject(DietaryVoteApiService);

  publicProfile$ = this.profileApiService.publicProfile$;

  /** The running week's leaderboard, live; see `LeaderboardApiService`. */
  weeklyLeaderboard$ = this.leaderboardApiService.weeklyLeaderboard$;

  /** Confirms or disputes a dietary label (issue #2197). */
  voteDietaryLabel(
    request: VoteDietaryLabelRequest,
  ): Promise<VoteDietaryLabelResult> {
    return this.dietaryVoteApiService.voteDietaryLabel(request);
  }

  /** A Bite's or a menu's dietary label counts, live (issue #2197). */
  dietaryLabelTallies$(
    scopeKey: string,
  ): Observable<Record<string, DietaryLabelTallies>> {
    return this.dietaryVoteApiService.tallies$(scopeKey);
  }

  /** The caller's own dietary votes in a scope (issue #2197). */
  loadOwnDietaryVotes(
    scopeKey: string,
    uid: string,
  ): Promise<Record<string, DietaryOwnVotes>> {
    return this.dietaryVoteApiService.loadOwnVotes(scopeKey, uid);
  }

  loadSettings(): Promise<Settings> {
    return this.settingsApiService.loadSettingsByUserId();
  }

  getExchangeRates(): Promise<Record<string, number>> {
    return this.exchangeRatesApiService.getExchangeRates();
  }

  saveNewReview(payload: {
    review: string;
    biteId: string;
  }): Promise<Review[]> {
    return this.reviewApiService.saveNewReview(payload);
  }

  saveReviewReply(payload: {
    review: string;
    biteId: string;
    parentReviewId: string;
    threadId: string;
  }): Promise<Review[]> {
    return this.reviewApiService.saveReply(payload);
  }

  /** Rejects when the write fails; see `ReviewApiService.updateReview`. */
  updateReview(payload: {
    reviewId: string;
    biteId: string;
    review: string;
  }): Promise<Review[]> {
    return this.reviewApiService.updateReview(payload);
  }

  /** Rejects when the delete fails; see `ReviewApiService.deleteReview`. */
  deleteReview(payload: {
    reviewId: string;
    biteId: string;
  }): Promise<Review[]> {
    return this.reviewApiService.deleteReview(payload);
  }

  /** Rejects when the report fails; see `ReviewApiService.reportReview`. */
  reportReview(
    reviewId: string,
    reason: ReviewReportReason,
  ): Promise<ReportReviewResult> {
    return this.reviewApiService.reportReview(reviewId, reason);
  }

  reviewsByBiteId(biteId: string): Promise<Review[]> {
    return this.reviewApiService.reviewsByBiteId(biteId);
  }

  saveSocialMediaLinksForRestaurant(
    restaurantId: string,
    links: Link[],
  ): Promise<void> {
    return this.restaurantApiService.saveSocialMediaLinksForRestaurant(
      restaurantId,
      links,
    );
  }

  saveDescriptionForRestaurant(
    restaurantId: string,
    description: string,
  ): Promise<void> {
    return this.restaurantApiService.saveDescriptionForRestaurant(
      restaurantId,
      description,
    );
  }

  saveOpeningHoursForRestaurant(
    restaurantId: string,
    openingHours: DaySchedule[],
  ): Promise<void> {
    return this.restaurantApiService.saveOpeningHoursForRestaurant(
      restaurantId,
      openingHours,
    );
  }

  /** A restaurant's menu, read without an account (GitHub issue #1102). */
  loadPublicMenu(restaurantId: string): Promise<PublicMenuResult | undefined> {
    return this.menuApiService.loadPublicMenu(restaurantId);
  }

  /** How this restaurant uses its QR codes (GitHub issue #1102). */
  saveTableOrderingForRestaurant(
    restaurantId: string,
    tableOrdering: TableOrderingSettings,
  ): Promise<void> {
    return this.restaurantApiService.saveTableOrderingForRestaurant(
      restaurantId,
      tableOrdering,
    );
  }

  /** Whether the restaurant has a gender-neutral restroom (GitHub issue #1830). */
  saveGenderNeutralRestroomForRestaurant(
    restaurantId: string,
    genderNeutralRestroom: boolean | undefined,
  ): Promise<void> {
    return this.restaurantApiService.saveGenderNeutralRestroomForRestaurant(
      restaurantId,
      genderNeutralRestroom,
    );
  }

  /** The kind of venue the restaurant states (GitHub issue #2131). */
  saveCategoriesForRestaurant(
    restaurantId: string,
    categories: RestaurantCategory[],
    mobile: boolean,
  ): Promise<void> {
    return this.restaurantApiService.saveCategoriesForRestaurant(
      restaurantId,
      categories,
      mobile,
    );
  }

  /** The restaurant's dietary statements and note (GitHub issue #2194). */
  saveDietaryStatementsForRestaurant(
    restaurantId: string,
    statements: RestaurantDietaryStatement[],
    crossContaminationNote: string,
  ): Promise<void> {
    return this.restaurantApiService.saveDietaryStatementsForRestaurant(
      restaurantId,
      statements,
      crossContaminationNote,
    );
  }

  saveAddressForRestaurant(
    restaurantId: string,
    address: Address,
  ): Promise<void> {
    return this.restaurantApiService.saveAddressForRestaurant(
      restaurantId,
      address,
    );
  }

  /** A mobile vendor's current position, or none (GitHub issue #2342). */
  saveCurrentPositionForRestaurant(
    restaurantId: string,
    currentPosition: RestaurantCurrentPosition | undefined,
  ): Promise<void> {
    return this.restaurantApiService.saveCurrentPositionForRestaurant(
      restaurantId,
      currentPosition,
    );
  }

  savePositionForRestaurant(
    restaurantId: string,
    position: Geopoint,
  ): Promise<void> {
    return this.restaurantApiService.savePositionForRestaurant(
      restaurantId,
      position,
    );
  }

  /** A failure is thrown, so the page can say so (issue #1952). */
  saveNewRestaurant(restaurant: Restaurant): Promise<string> {
    return this.restaurantApiService.saveNewRestaurant(restaurant);
  }

  createBiteTrail(
    trailData: Omit<
      BiteTrail,
      | 'id'
      | 'createdAt'
      | 'createdAtTimestamp'
      | 'updatedAt'
      | 'updatedAtTimestamp'
    >,
  ): Promise<string> {
    return this.biteTrailApiService.createBiteTrail(trailData);
  }

  /** Restaurants near a position, with or without Bites (issue #2308). */
  loadRestaurantsNear(
    center: Geopoint,
    radiusInM: number,
  ): Promise<Restaurant[]> {
    return loadRestaurantsNear(center, radiusInM);
  }

  /** The mobile vendors the account holds (GitHub issue #2345). */
  loadMobileVendorsHeldBy(userId: string): Promise<Restaurant[]> {
    return loadMobileVendorsHeldBy(userId);
  }

  /**
   * The mobile vendors near a position, at their current position, leaving
   * out every one whose position is unknown right now (issue #2343).
   */
  loadMobileVendorsNear(
    center: Geopoint,
    radiusInM: number,
  ): Promise<Restaurant[]> {
    return loadMobileVendorsNear(center, radiusInM);
  }

  /** Whether the account follows the restaurant (issue #2132). */
  isFollowingRestaurant(
    userId: string,
    restaurantId: string,
  ): Promise<boolean> {
    return isFollowingRestaurant(userId, restaurantId);
  }

  /** Follows a restaurant (issue #2132). Errors are left to the caller. */
  followRestaurant(userId: string, restaurantId: string): Promise<void> {
    return followRestaurant(userId, restaurantId);
  }

  /** Unfollows a restaurant (issue #2132). Errors are left to the caller. */
  unfollowRestaurant(userId: string, restaurantId: string): Promise<void> {
    return unfollowRestaurant(userId, restaurantId);
  }

  loadRestaurant(restaurantId: string): Promise<Restaurant | undefined> {
    return this.restaurantApiService.loadRestaurantById(restaurantId);
  }

  /** See {@link RestaurantApiService.uploadRestaurantImageForUrl} (#1504). */
  uploadRestaurantImageForUrl(key: string, image: string): Promise<string> {
    return this.restaurantApiService.uploadRestaurantImageForUrl(key, image);
  }

  uploadRestaurantImage(
    restaurantId: string,
    photo: string,
    callbackFn: (p: CreateAndUploadImageCallbackParams) => void,
  ): Promise<void> {
    return this.restaurantApiService.uploadRestaurantImage(
      restaurantId,
      photo,
      callbackFn,
    );
  }

  /** See {@link RestaurantApiService.photoVerdict$} (GitHub issue #2141). */
  restaurantPhotoVerdict$(
    restaurantId: string,
    afterPending: boolean,
  ): Observable<FolderPhotoVerdict> {
    return this.restaurantApiService.photoVerdict$(restaurantId, afterPending);
  }

  /** See {@link BiteTrailApiService.photoVerdict$} (GitHub issue #2141). */
  biteTrailPhotoVerdict$(
    biteTrailId: string,
    options?: { afterPending: boolean },
  ): Observable<FolderPhotoVerdict> {
    return this.biteTrailApiService.photoVerdict$(biteTrailId, options);
  }

  /** See {@link BiteTrailApiService.updateBiteTrail} (GitHub issue #2372). */
  updateBiteTrail(
    biteTrailId: string,
    edit: BiteTrailEdit,
    options: { withPhoto: boolean },
  ): Promise<void> {
    return this.biteTrailApiService.updateBiteTrail(biteTrailId, edit, options);
  }

  /** See {@link BiteTrailApiService.uploadPhoto} (GitHub issue #2372). */
  uploadBiteTrailPhoto(biteTrailId: string, image: string): Promise<void> {
    return this.biteTrailApiService.uploadPhoto(biteTrailId, image);
  }

  setRestaurantImageStatus(
    restaurantId: string,
    imageStatus: 'pending' | 'failed',
    imageUploadStartedAt?: number,
  ): Promise<void> {
    return this.restaurantApiService.setRestaurantImageStatus(
      restaurantId,
      imageStatus,
      imageUploadStartedAt,
    );
  }

  markMenuReviewed(restaurantId: string): Promise<void> {
    return this.restaurantApiService.markMenuReviewed(restaurantId);
  }

  createMenuForRestaurant(restaurantId: string): Promise<string> {
    return this.restaurantApiService.createMenuForRestaurant(restaurantId);
  }

  /**
   * Returns the promise rather than dropping it. A menu save can now be
   * *refused* — by the ownership-scoped rules, if the caller does not hold the
   * restaurant (issue #1078) — and a caller that cannot see the rejection
   * navigates away from the editor as though the save had worked, losing the
   * change without saying so.
   */
  /** What people thought of each dish on one menu (GitHub issue #1113). */
  loadMenuItemStats(
    restaurantId: string,
  ): Promise<Record<string, MenuItemStats>> {
    return this.menuApiService.loadMenuItemStats(restaurantId);
  }

  /** The Bites written about one dish, newest first. */
  loadBitesForMenuItem(menuItemId: string): Promise<Bite[]> {
    return this.menuApiService.loadBitesForMenuItem(menuItemId);
  }

  /** Every Bite about one restaurant, newest first (issue #2216). */
  loadBitesForRestaurant(restaurantId: string): Promise<Bite[]> {
    return this.menuApiService.loadBitesForRestaurant(restaurantId);
  }

  /**
   * A mobile vendor's Bites (issue #2344): the Bites linked to the restaurant,
   * wherever they were eaten, newest first and at most the read's 300. The
   * visibility the nearby read applies on the backend is applied here: a Bite
   * hidden from guests reaches its own poster only, and a blocked account's
   * Bite nobody who blocked it.
   */
  async loadLinkedRestaurantBites(
    restaurantId: string,
    viewerUid: string | undefined,
    blockedUserIds: readonly string[] = [],
  ): Promise<Bite[]> {
    const blocked = new Set(blockedUserIds);
    const bites = await this.loadBitesForRestaurant(restaurantId);

    return bites.filter(
      (bite) =>
        isBiteVisibleTo(bite, viewerUid) &&
        !(bite.userId && blocked.has(bite.userId)),
    );
  }

  /** An owner's link between a guest's Bite and a dish (issue #2216). */
  linkBiteToMenuItem(
    request: LinkBiteToMenuItemRequest,
  ): Promise<LinkBiteToMenuItemResult> {
    return this.menuApiService.linkBiteToMenuItem(request);
  }

  /** The unlinked Bites naming a mobile vendor (issue #2346). */
  listUnlinkedBitesForRestaurant(
    restaurantId: string,
  ): Promise<UnlinkedBite[]> {
    return this.menuApiService.listUnlinkedBitesForRestaurant(restaurantId);
  }

  /** Links an earlier Bite to a mobile vendor (issue #2346). */
  linkBiteToRestaurant(
    request: UnlinkedBiteRequest,
  ): Promise<LinkBiteToRestaurantResult> {
    return this.menuApiService.linkBiteToRestaurant(request);
  }

  /** Says an earlier Bite is not a mobile vendor's (issue #2346). */
  dismissUnlinkedBite(
    request: UnlinkedBiteRequest,
  ): Promise<DismissUnlinkedBiteResult> {
    return this.menuApiService.dismissUnlinkedBite(request);
  }

  saveMenu(menu: Menu, restaurantId: string | undefined): Promise<void> {
    return this.menuApiService.saveMenu(menu, restaurantId);
  }

  /** Asks for a removed dietary label back (issue #2199). */
  requestDietaryLabelRestoration(
    request: RequestDietaryLabelRestorationRequest,
  ): Promise<RequestDietaryLabelRestorationResult> {
    return this.menuApiService.requestDietaryLabelRestoration(request);
  }

  /** The evidence photo for a restoration request (issue #2199). */
  uploadDietaryEvidence(removalId: string, photo: string): Promise<void> {
    return this.menuApiService.uploadDietaryEvidence(removalId, photo);
  }

  /** The image check's verdict on that photo, as it lands. */
  dietaryEvidenceVerdict$(removalId: string): Observable<FolderPhotoVerdict> {
    return this.menuApiService.dietaryEvidenceVerdict$(removalId);
  }

  /** A menu's dietary labels, through the callable (issue #2198). */
  saveMenuDietaryLabels(
    request: SaveMenuDietaryLabelsRequest,
  ): Promise<SaveMenuDietaryLabelsResult> {
    return this.menuApiService.saveMenuDietaryLabels(request);
  }

  /** The currency this menu's prices are stated in (GitHub issue #1102). */
  saveMenuCurrency(
    menuId: string,
    restaurantId: string | undefined,
    currency: string,
  ): Promise<void> {
    return this.menuApiService.saveMenuCurrency(menuId, restaurantId, currency);
  }

  /** The owner takes a menu built from Bites as their own (issue #2214). */
  confirmMenuAsOwn(
    menuId: string,
    restaurantId: string | undefined,
  ): Promise<void> {
    return this.menuApiService.confirmMenuAsOwn(menuId, restaurantId);
  }

  loadMenu(menuId: string): Promise<Menu | undefined> {
    return this.menuApiService.loadMenu(menuId);
  }

  async removeLike(like: Like): Promise<Like> {
    return this.likeApiService.removeLike(like);
  }

  saveLike(like: Like): Promise<Like | undefined> {
    return this.likeApiService.saveLike(like);
  }

  createBucketList(bucketlistName: string): Promise<void> {
    return this.bucketlistApiService.createBucketList(bucketlistName);
  }

  removeBiteFromBucketlist(
    params: RemoveBiteFromBucketlistParams,
  ): Promise<void> {
    return this.bucketlistApiService.removeBiteFromBucketlist(params);
  }

  createBucketListAndSaveBiteIdToBucketList(
    params: CreateAndSaveToBucketListParams,
  ): Promise<Bucketlist> {
    return this.bucketlistApiService.createBucketListAndSaveBiteIdToBucketList(
      params,
    );
  }

  saveBiteIdToBucketList(params: SaveToBucketListParams): Promise<Bucketlist> {
    return this.bucketlistApiService.saveBiteIdToBucketList(params);
  }

  addSpotToBucketlist(bucketlistId: string, spot: Spot): Promise<void> {
    return this.bucketlistApiService.addSpotToBucketlist(bucketlistId, spot);
  }

  removeSpotFromBucketlist(
    bucketlistId: string,
    placeId: string,
  ): Promise<void> {
    return this.bucketlistApiService.removeSpotFromBucketlist(
      bucketlistId,
      placeId,
    );
  }

  async getUserByBiteId(bite: Bite | undefined): Promise<PublicUser | void> {
    return this.profileApiService.getUserByBiteId(bite);
  }

  async getUserById(biteCreatorId: string): Promise<PublicUser | void> {
    return this.profileApiService.getUserById(biteCreatorId);
  }

  saveEditedBite(bite: Bite): Promise<Bite> {
    return this.biteApiService.saveEditedBite(bite);
  }

  saveNewBite(biteWithoutImage: Omit<Bite, 'image'>): Promise<Bite> {
    return this.biteApiService.saveNewBite(biteWithoutImage);
  }

  saveBitePhotoPosition(
    biteId: string,
    photoPosition: Geopoint | null,
  ): Promise<void> {
    return this.biteApiService.saveBitePhotoPosition(biteId, photoPosition);
  }

  loadBitePhotoPosition(biteId: string): Promise<Geopoint | undefined> {
    return this.biteApiService.loadBitePhotoPosition(biteId);
  }

  uploadImage(
    bite: Bite,
    callbackFn: (p: CreateAndUploadImageCallbackParams) => void,
  ): Promise<void> {
    return this.biteApiService.uploadImage(bite, callbackFn);
  }

  setBiteImageStatus(
    biteId: string,
    imageStatus: Bite['imageStatus'],
  ): Promise<void> {
    return this.biteApiService.setImageStatus(biteId, imageStatus);
  }

  findLocalBiteImage(biteId: string): Promise<LocalImageFile | undefined> {
    return this.biteApiService.findLocalImage(biteId);
  }

  uploadBiteImageFromLocalFile(
    biteId: string,
    fileUri: string,
    callbackFn: (p: CreateAndUploadImageCallbackParams) => void,
  ): Promise<void> {
    return this.biteApiService.uploadImageFromLocalFile(
      biteId,
      fileUri,
      callbackFn,
    );
  }

  updateUser(
    publicUser: PublicUser,
    currentPhotoUrl?: string,
  ): Promise<PublicUser> {
    return this.profileApiService.updateUser(publicUser, currentPhotoUrl);
  }

  /** See {@link ProfileApiService.saveProfile}: a failure is thrown. */
  saveProfile(
    publicUser: PublicUser,
    photoUploadStartedAt?: number,
  ): Promise<PublicUser> {
    return this.profileApiService.saveProfile(publicUser, photoUploadStartedAt);
  }

  uploadProfilePhoto(
    userId: string,
    photo: string,
    callbackFn: (p: CreateAndUploadImageCallbackParams) => void,
  ): Promise<void> {
    return this.profileApiService.uploadProfilePhoto(userId, photo, callbackFn);
  }

  findLocalProfilePhoto(userId: string): Promise<string | undefined> {
    return this.profileApiService.findLocalProfilePhoto(userId);
  }

  setProfilePhotoStatus(
    userId: string,
    photoStatus: 'pending' | 'failed',
    photoUploadStartedAt?: number,
  ): Promise<void> {
    return this.profileApiService.setProfilePhotoStatus(
      userId,
      photoStatus,
      photoUploadStartedAt,
    );
  }

  saveUser(): void {
    this.profileApiService.saveUser(true);
  }

  markOnboardingComplete(version: number): Promise<void> {
    return this.profileApiService.markOnboardingComplete(version);
  }

  saveSettings(settings: Settings): Promise<void> {
    return this.settingsApiService.saveSettings(settings);
  }

  updateLastSeen(): Promise<void> {
    return this.profileApiService.updateLastSeen();
  }

  updateUserMetadata(): Promise<void> {
    return this.profileApiService.updateUserMetadata();
  }

  claimFirstBiteActivation(): Promise<ClaimFirstBiteResult> {
    return this.profileApiService.claimFirstBiteActivation();
  }

  syncEmailVerificationStatus(): Promise<
    Pick<
      PublicUser,
      | 'emailVerified'
      | 'emailVerificationRequired'
      | 'emailVerificationProvider'
      | 'emailVerificationReminderCount'
      | 'emailVerificationLastSentAt'
      | 'emailVerificationLastSentAtTimestamp'
      | 'emailVerificationManualLastSentAt'
      | 'emailVerificationManualLastSentAtTimestamp'
    >
  > {
    return this.profileApiService.syncEmailVerificationStatus();
  }

  resendEmailVerification(): Promise<void> {
    return this.profileApiService.resendEmailVerification();
  }

  deleteOwnAccount(): Promise<DeleteOwnAccountResult> {
    return this.accountApiService.deleteOwnAccount();
  }

  claimDisplayName(
    displayName: string,
  ): Promise<{ displayName: string; normalizedDisplayName: string }> {
    return this.profileApiService.claimDisplayName(displayName);
  }

  checkDisplayNameAvailability(
    displayName: string,
  ): Promise<{ available: boolean; normalizedDisplayName: string }> {
    return this.profileApiService.checkDisplayNameAvailability(displayName);
  }

  async followUser(user: PublicUser): Promise<boolean> {
    return this.profileApiService.followUser(user);
  }

  requestFollow(userId: string): Promise<RequestFollowResult> {
    return this.profileApiService.requestFollow(userId);
  }

  withdrawFollowRequest(userId: string): Promise<WithdrawFollowRequestResult> {
    return this.profileApiService.withdrawFollowRequest(userId);
  }

  /** Pending requests to follow the signed-in user's profile (#2165). */
  countPendingFollowRequests(): Promise<number> {
    return this.profileApiService.countPendingFollowRequests();
  }

  async followsAnyone(): Promise<boolean | undefined> {
    return this.profileApiService.followsAnyone();
  }

  async unfollowUser(user: PublicUser): Promise<void> {
    await this.profileApiService.unfollowUser(user);
  }

  blockUser(userId: string): Promise<void> {
    return this.profileApiService.blockUser(userId);
  }

  unblockUser(userId: string): Promise<void> {
    return this.profileApiService.unblockUser(userId);
  }

  reportUser(
    userId: string,
    reason: UserReportReason,
  ): Promise<ReportUserResult> {
    return this.profileApiService.reportUser(userId, reason);
  }

  fetchBlockedUserIds(): Promise<string[]> {
    return this.profileApiService.fetchBlockedUserIds();
  }

  async bitesByPosition(position: GeolocationPosition): Promise<Bite[]> {
    return this.biteApiService.loadBitesByLocation(position);
  }

  async getCurrencyByPosition(
    position?: Geopoint,
  ): Promise<string | undefined> {
    return this.biteApiService.getCurrencyByPosition(position);
  }

  async bitesByUser(userUid: string): Promise<Bite[]> {
    return this.biteApiService.loadBitesByUser(userUid);
  }

  /** Whether the user has posted any Bite, without loading them. */
  async hasBitesByUser(userUid: string): Promise<boolean> {
    return this.biteApiService.hasBitesByUser(userUid);
  }

  async weeklyBites(range?: WeekRange): Promise<WeeklyBites | undefined> {
    return this.biteApiService.loadWeeklyBites(range);
  }

  async searchPlaces(
    searchText: string,
    position?: Geopoint,
  ): Promise<GooglePlace[]> {
    return this.biteApiService.searchPlaces(searchText, position);
  }

  async searchNearbyPlaces(position: Geopoint): Promise<GooglePlace[]> {
    return this.biteApiService.searchNearbyPlaces(position);
  }

  async getPlaceDetails(placeId: string): Promise<PlaceDetails | undefined> {
    return this.biteApiService.getPlaceDetails(placeId);
  }

  async reportBite(
    biteId: string,
    reason: BiteReportReason,
  ): Promise<ReportBiteResult> {
    return this.biteApiService.reportBite(biteId, reason);
  }

  /** The caller leaves a Bite they were tagged in (GitHub issue #1920). */
  async removeSelfFromBiteTags(biteId: string): Promise<void> {
    return this.biteApiService.removeSelfFromBiteTags(biteId);
  }

  async biteById(biteId: string): Promise<Bite> {
    return this.biteApiService.loadBiteById(biteId);
  }

  async bitesByBucketlist(bucketlist: Bucketlist): Promise<Bite[]> {
    return this.biteApiService.loadBitesByBucketlist(bucketlist);
  }

  /** The Bites of the people the member follows (GitHub issue #2387). */
  async timelineBites(): Promise<Bite[]> {
    return this.biteApiService.loadTimelineBites();
  }

  /** The timeline with when the member opened each Bite (issue #2470). */
  async timeline(): Promise<TimelineBite[]> {
    return this.biteApiService.loadTimeline();
  }

  /** Marks a timeline Bite opened (issue #2470). */
  async markTimelineBiteViewed(
    biteId: string,
    viewedAt: string,
  ): Promise<void> {
    return this.biteApiService.markTimelineBiteViewed(biteId, viewedAt);
  }

  async deleteBite(bite: Bite): Promise<Bite> {
    return this.biteApiService.deleteBite(bite);
  }

  async loadLikesForBites(bites: Bite[], userId: string): Promise<Like[]> {
    return this.likeApiService.loadLikesForBites(bites, userId);
  }

  restaurants(restaurantId: string): Promise<Restaurant | undefined> {
    return this.restaurantApiService.loadRestaurantById(restaurantId);
  }

  menus(menuId: string): Promise<Menu | undefined> {
    return this.menuApiService.loadMenu(menuId);
  }

  loadBucketlistsByUserId(uid: string): Promise<Bucketlist[]> {
    return this.bucketlistApiService.loadBucketlistsByUserId(uid);
  }

  deleteBucketlist(bucketlistId: string): Promise<void> {
    return this.bucketlistApiService.deleteBucketlist(bucketlistId);
  }

  updateBucketlistName(bucketlistId: string, name: string): Promise<void> {
    return this.bucketlistApiService.updateBucketlistName(bucketlistId, name);
  }

  updateBucketlistTriedOutStatus(params: {
    bucketlistId: string;
    biteId: string;
    checked: boolean;
  }): Promise<void> {
    return this.bucketlistApiService.updateBucketlistTriedOutStatus(params);
  }

  createBucketListFromBiteTrail(
    params: CreateBucketListFromBiteTrailParams,
  ): Promise<Bucketlist> {
    return this.bucketlistApiService.createBucketListFromBiteTrail(params);
  }

  latestBites$(number: number): Observable<Bite[]> {
    return this.biteApiService.latestBites$(number);
  }

  async fetchFollowMetadata(userId: string): Promise<{
    followers: number;
    following: number;
    isFollowedByMe: boolean;
    isRequestedByMe: boolean;
  }> {
    // Prefer the aggregate counts stored on the user document over loading the
    // whole followers/following subcollections, mirroring how `biteCount` is
    // preferred on the profile. The subcollections are only read when the
    // aggregates are missing (e.g. a user not yet backfilled).
    const user = await this.profileApiService.getUserById(userId);
    const followersCount = user?.followersCount;
    const followingCount = user?.followingCount;

    if (
      typeof followersCount === 'number' &&
      typeof followingCount === 'number'
    ) {
      const [isFollowedByMe, isRequestedByMe] = await Promise.all([
        this.profileApiService.isFollowedByCurrentUser(userId),
        this.profileApiService.followRequestPending(userId),
      ]);

      return {
        followers: followersCount,
        following: followingCount,
        isFollowedByMe,
        isRequestedByMe,
      };
    }

    const followers = await this.profileApiService.fetchFollowers(userId);
    const following = await this.profileApiService.fetchFollowing(userId);
    const isCurrentUserFollowing =
      await this.profileApiService.isCurrentUserFollowing(followers);
    const isRequestedByMe =
      await this.profileApiService.followRequestPending(userId);

    return {
      followers: followers.length ?? 0,
      following: following.length ?? 0,
      isFollowedByMe: isCurrentUserFollowing,
      isRequestedByMe,
    };
  }

  fetchFollowersWithDetails(userId: string): Promise<PublicUser[]> {
    return this.profileApiService.fetchFollowersWithDetails(userId);
  }

  fetchFollowingWithDetails(userId: string): Promise<PublicUser[]> {
    return this.profileApiService.fetchFollowingWithDetails(userId);
  }
}
