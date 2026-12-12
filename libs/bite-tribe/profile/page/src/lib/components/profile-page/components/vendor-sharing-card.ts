import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { IonIcon, IonSpinner, IonToggle } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import type { VendorSharingProblemReason } from 'bite-tribe/vendor-sharing-data-access';

const PROBLEM_KEYS: Record<VendorSharingProblemReason, string> = {
  'permission-denied': 'vendor-sharing-permission-denied',
  'no-fix': 'vendor-sharing-no-fix',
  'stop-failed': 'vendor-sharing-stop-failed',
  'background-refused': 'vendor-sharing-background-refused',
};

/**
 * "Your mobile vendor" on the own profile (GitHub issue #2345): one card for
 * each mobile vendor the account holds, with the switch that shares its
 * position from this phone while the app is open. While sharing, a second
 * switch keeps it going with the app in the background (GitHub issue #2347).
 */
@Component({
  selector: 'vendor-sharing-card',
  templateUrl: 'vendor-sharing-card.html',
  styleUrl: 'vendor-sharing-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonSpinner, IonToggle, TranslocoPipe],
})
export class VendorSharingCard {
  vendorName = input.required<string>();
  sharing = input(false);
  /** Switching on is under way: asking for access and finding a position. */
  starting = input(false);
  problem = input<VendorSharingProblemReason | undefined>();
  /**
   * Sharing is on, but no position reached guests for 2 minutes (GitHub issue
   * #2483).
   */
  stalled = input(false);
  /** "Keep sharing in the background" is on (GitHub issue #2347). */
  background = input(false);
  /** Background access is being asked for. */
  backgroundStarting = input(false);

  /** The switch was flipped: `true` to share, `false` to stop. */
  readonly shareChange = output<boolean>();
  /** The background switch was flipped: `true` to keep sharing, `false` not. */
  readonly backgroundChange = output<boolean>();

  isStalled = computed((): boolean => this.sharing() && this.stalled());

  hintKey = computed((): string => {
    if (this.isStalled()) {
      return 'vendor-sharing-hint-stalled';
    }

    if (!this.sharing()) {
      return 'vendor-sharing-hint-off';
    }

    return this.background()
      ? 'vendor-sharing-hint-background'
      : 'vendor-sharing-hint-on';
  });

  problemKey = computed((): string | undefined => {
    const problem = this.problem();

    return problem ? PROBLEM_KEYS[problem] : undefined;
  });

  onToggle(event: CustomEvent<{ checked: boolean }>): void {
    // The switch shows what is true, not what was tapped: it turns on once
    // sharing has started, and stays off when access was refused.
    (event.target as HTMLIonToggleElement).checked =
      this.sharing() || this.starting();
    this.shareChange.emit(event.detail.checked);
  }

  onBackgroundToggle(event: CustomEvent<{ checked: boolean }>): void {
    // As above: on once background access is granted, off when refused.
    (event.target as HTMLIonToggleElement).checked =
      this.background() || this.backgroundStarting();
    this.backgroundChange.emit(event.detail.checked);
  }
}
