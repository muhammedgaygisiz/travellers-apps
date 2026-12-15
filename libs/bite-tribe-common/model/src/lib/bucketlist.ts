import type { Spot } from './spot';

export interface TriedOutBucketlistBite {
  biteId: string;
  date: string;
  timestamp: number;
}

export interface Bucketlist {
  id: string;
  userId: string;
  name: string;
  biteIds: string[];
  triedOutBites?: TriedOutBucketlistBite[];
  biteTrailId?: string;
  /** Places to try, next to the Bites (issue #2500). */
  spots?: Spot[];

  createdAt?: string;
  createdAtTimestamp?: number;
  updatedAt?: string;
  updatedAtTimestamp?: number;
}
