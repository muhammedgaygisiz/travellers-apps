import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ProfileService } from './profile.service';
import { ProfileComponent } from '../components/profile-page/profile.component';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';

@Component({
  selector: 'profile-container',
  template: `
    <profile-page
      class="ion-page"
      [isAuthenticated]="service.isAuthenticated()"
      [isLoading]="profile.user.isLoading()"
      [user]="profile.userValue()"
      [bites]="profile.bites()"
      [userId]="service.userId()"
      [profileMetadata]="service.profileMetadata()"
      [isBlocked]="profile.isBlockedByMe()"
      (biteClick)="service.biteClicked($event)"
      enableImageRetry
      (retryImageUpload)="service.retryBiteImageUpload($event)"
      (logoutClick)="service.logout()"
      (menuNavigate)="service.onMenuNavigate($event)"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (gotoEditProfile)="service.gotoEditProfile()"
      [pendingPhoto]="service.pendingProfilePhoto()"
      (retryPhotoUpload)="service.retryProfilePhotoUpload()"
      (followButtonClick)="service.followButtonClicked($event)"
      (unfollowButtonClick)="service.unfollowButtonClicked($event)"
      (withdrawFollowRequestClick)="
        service.withdrawFollowRequestClicked($event)
      "
      (blockButtonClick)="service.blockButtonClicked($event)"
      (unblockButtonClick)="service.unblockButtonClicked($event)"
      (reportProfile)="service.reportUser($event)"
      (followersClick)="service.gotoFollowers($event)"
      (followingClick)="service.gotoFollowing($event)"
      (worldClick)="service.gotoWorld($event)"
      (weeklyBadgeClick)="service.gotoWeeklyStandings($event)"
    />
  `,
  imports: [ProfileComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileContainer {
  service = inject(ProfileService);
  private readonly route = inject(ActivatedRoute);

  /**
   * The id from this page's own route, which keeps it while another page is
   * open on top. The router's current URL does not: on `/bite/:id` it has no
   * user id, and the page lost its content underneath (issue #2424).
   */
  private readonly profileUserId = toSignal(
    this.route.paramMap.pipe(
      map((params) => params.get('userId') ?? undefined),
    ),
    { initialValue: this.route.snapshot.paramMap.get('userId') ?? undefined },
  );

  readonly profile = this.service.openProfile(this.profileUserId);

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({
      screenName: 'User Profile',
    });
  }
}
