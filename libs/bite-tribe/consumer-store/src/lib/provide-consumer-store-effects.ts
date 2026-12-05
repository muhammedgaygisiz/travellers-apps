import type { EnvironmentProviders } from '@angular/core';
import { provideEffects } from '@ngrx/effects';
import { ConsumerAppEffect } from './app/effects';
import { BiteEffects } from './bites/effects';
import { BucketListEffect } from './bucketlists/effects';
import { FilteringAndSortingEffects } from './filtering-and-sorting/effects';
import { LikeEffects } from './likes/effects';
import { ReviewEffects } from './reviews/effects';
import { ServiceWorkerEffects } from './service-worker/effects';
import { TripEffects } from './trips/effects';

/**
 * The consumer app's own effects, registered on top of the shared ones that
 * `provideBiteTribeStore` brings (GitHub issue #2427).
 *
 * Only the consumer shell calls it. The business and admin apps register the
 * shared store alone, so a celebration, a Bite feed listener or a
 * service-worker prompt can never start in either of them.
 */
export const provideConsumerStoreEffects = (): EnvironmentProviders =>
  provideEffects(
    ConsumerAppEffect,
    BiteEffects,
    LikeEffects,
    ReviewEffects,
    BucketListEffect,
    TripEffects,
    ServiceWorkerEffects,
    FilteringAndSortingEffects,
  );
