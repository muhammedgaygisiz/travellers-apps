import { createEntityAdapter, EntityState } from '@ngrx/entity';
import type { Bucketlist } from 'model';

export const adapter = createEntityAdapter<Bucketlist>();

/**
 * `loaded` tells a list that is missing from one that is not read yet, so a
 * trip whose plan list was deleted reads as no plan, not as loading (#2501).
 */
export type BucketlistState = EntityState<Bucketlist> & { loaded?: boolean };

export const initialState: BucketlistState = adapter.getInitialState({
  loaded: false,
});
