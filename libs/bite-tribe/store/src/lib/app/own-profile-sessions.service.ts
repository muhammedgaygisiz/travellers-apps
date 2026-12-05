import { inject, Injectable } from '@angular/core';
import { Actions, ofType } from '@ngrx/effects';
import { EMPTY, map, Observable, share } from 'rxjs';
import { BiteTribeApiService } from 'bite-tribe/api';
import { fromAuth } from 'ta-firestore';
import type { PublicUser } from 'model';

@Injectable({ providedIn: 'root' })
export class OwnProfileSessionsService {
  private readonly actions$ = inject(Actions);
  private readonly api = inject(BiteTribeApiService);

  /**
   * The signed-in user's own document, live for the session: one inner
   * observable per sign-in, and EMPTY on sign-out.
   *
   * Each sign-in's stream is shared, so `AppEffect.loadPublicProfile$` and
   * the consumer app's `ConsumerAppEffect` listen through one Firestore
   * snapshot listener, which bills one read per change to the document. It
   * is a root service rather than a field of either effect class so the two
   * classes, which live in different libraries, still share that one
   * listener (GitHub issue #2427). The
   * celebrations held that listener for the session already, so keeping the
   * store live costs no read it did not already pay (issue #2148). A new
   * sign-in switches to a new stream, which is what gives the celebrations a
   * fresh baseline; signing out removes the listener.
   */
  readonly sessions$: Observable<Observable<PublicUser & { id?: string }>> =
    this.actions$.pipe(
      ofType(fromAuth.AuthActions.loadedUser),
      map(({ user }) => (user ? this.api.publicProfile$.pipe(share()) : EMPTY)),
      share(),
    );
}
