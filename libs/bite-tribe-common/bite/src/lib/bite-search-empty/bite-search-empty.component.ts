import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonButton, IonText } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * What a Bite list shows when its search term excludes every Bite. The Bites
 * are still there, so the copy names the term as the cause and offers to clear
 * it rather than inviting a first Bite (issue #1331). Shared by My Bites and
 * somebody else's profile (issue #2424), so both read the same.
 */
@Component({
  selector: 'bt-bite-search-empty',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonButton, IonText, TranslocoPipe],
  template: `
    <ion-text color="primary" data-testid="empty-search-message">
      {{ 'no-bites-match-search' | transloco: { term: term() } }}
    </ion-text>

    <ion-button
      fill="clear"
      data-testid="clear-search"
      (click)="clearSearch.emit()"
    >
      {{ 'clear-search' | transloco }}
    </ion-button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
  `,
})
export class BiteSearchEmptyComponent {
  readonly term = input.required<string>();
  readonly clearSearch = output<void>();
}
