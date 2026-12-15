import { inject, Injectable } from '@angular/core';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import type { QueryNonFilterConstraint } from '@capacitor-firebase/firestore';
import { AuthService } from 'ta-firestore';
import { tripBiteRange } from 'model';
import type { Bite, Trip, TripDraft } from 'model';
import {
  BITE_COLLECTION,
  BUCKETLIST_COLLECTION,
  TRIP_COLLECTION,
} from '../utils/constants';
import { toBite } from '../utils/to-bite';

/**
 * Reads and writes the signed-in user's trips, and reads a trip's Bites.
 *
 * Unlike the bucket list service, failures are not swallowed here: a write the
 * user is told succeeded must have succeeded, so callers see the error.
 * `firestore.rules` keeps every trip private to its owner (issue #2352).
 */
@Injectable({ providedIn: 'root' })
export class TripApiService {
  private readonly authService = inject(AuthService);

  private requireUid(): string {
    const uid = this.authService.getUser()?.uid;

    if (!uid) {
      throw new Error('User not authenticated');
    }

    return uid;
  }

  async loadMyTrips(): Promise<Trip[]> {
    const uid = this.requireUid();

    const result = await FirebaseFirestore.getCollection({
      reference: TRIP_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          { type: 'where', fieldPath: 'userId', opStr: '==', value: uid },
        ],
      },
    });

    return result.snapshots.map(
      (snapshot) => ({ ...snapshot.data, id: snapshot.id }) as Trip,
    );
  }

  /**
   * `bucketlistId` links the trip to its plan in the same write (issue #2506);
   * the rules accept it only for the caller's own list.
   */
  async createTrip(draft: TripDraft, bucketlistId?: string): Promise<Trip> {
    const uid = this.requireUid();
    const now = Date.now();

    const docResult = await FirebaseFirestore.addDocument({
      reference: TRIP_COLLECTION,
      data: {
        userId: uid,
        ...toTripFields(draft),
        ...(bucketlistId ? { bucketlistId } : {}),
        createdAt: new Date(now).toISOString(),
        createdAtTimestamp: now,
      },
    });

    const result = await FirebaseFirestore.getDocument({
      reference: docResult.reference.path,
    });

    return { ...result.snapshot.data, id: result.snapshot.id } as Trip;
  }

  /**
   * Replaces the whole document so an end date that was cleared is removed
   * rather than left behind; `updateDocument` cannot delete a field here.
   */
  async updateTrip(trip: Trip, draft: TripDraft): Promise<void> {
    const now = Date.now();

    await FirebaseFirestore.setDocument({
      reference: `${TRIP_COLLECTION}/${trip.id}`,
      data: {
        userId: trip.userId,
        ...toTripFields(draft),
        ...(trip.createdAt ? { createdAt: trip.createdAt } : {}),
        ...(trip.createdAtTimestamp !== undefined
          ? { createdAtTimestamp: trip.createdAtTimestamp }
          : {}),
        // Carried over: this write replaces the document, and editing the
        // dates must not drop the trip's plan (issue #2500).
        ...(trip.bucketlistId ? { bucketlistId: trip.bucketlistId } : {}),
        updatedAt: new Date(now).toISOString(),
        updatedAtTimestamp: now,
      },
    });
  }

  /**
   * Creates a Bucket List named after the trip and links it as the trip's
   * plan (issue #2501). Two writes: should the link fail, the new list stays
   * in My Bucket Lists, where it can still be picked.
   */
  async createTripPlan(trip: Trip): Promise<Trip> {
    const userId = this.requireUid();
    const now = Date.now();
    const { reference } = await FirebaseFirestore.addDocument({
      reference: BUCKETLIST_COLLECTION,
      data: {
        userId,
        name: trip.title,
        biteIds: [],
        createdAt: new Date(now).toISOString(),
        createdAtTimestamp: now,
      },
    });

    return this.setTripPlan(trip, reference.id);
  }

  /**
   * Links a Bucket List as the trip's plan, or unlinks it when `bucketlistId`
   * is undefined (issue #2500). The whole document is written, as in
   * {@link updateTrip}, because unlinking removes the field. Neither the list
   * nor the trip's Bites are touched.
   */
  async setTripPlan(trip: Trip, bucketlistId?: string): Promise<Trip> {
    const now = Date.now();
    const { id, ...stored } = trip;
    // Firestore refuses `undefined`, so a field the trip does not have is left
    // out rather than written empty.
    const fields = Object.fromEntries(
      Object.entries(stored).filter(
        ([key, value]) => key !== 'bucketlistId' && value !== undefined,
      ),
    ) as Omit<Trip, 'id'>;
    const data = {
      ...fields,
      ...(bucketlistId ? { bucketlistId } : {}),
      updatedAt: new Date(now).toISOString(),
      updatedAtTimestamp: now,
    };

    await FirebaseFirestore.setDocument({
      reference: `${TRIP_COLLECTION}/${id}`,
      data,
    });

    return { ...data, id };
  }

  /** Deletes the trip only. Its Bites are not touched. */
  async deleteTrip(tripId: string): Promise<void> {
    await FirebaseFirestore.deleteDocument({
      reference: `${TRIP_COLLECTION}/${tripId}`,
    });
  }

  /**
   * The trip owner's Bites created inside the trip's range, newest first.
   *
   * Filtered on the owner so another user's Bites in the same days never
   * join, whoever's trip this is. Served by the `bites` index on `userId`
   * ascending and `createdAtTimestamp` descending.
   */
  async loadTripBites(
    trip: Pick<Trip, 'userId' | 'startDate' | 'endDate'>,
  ): Promise<Bite[]> {
    const { fromTimestamp, toTimestamp } = tripBiteRange(trip);
    const orderNewestFirst: QueryNonFilterConstraint[] = [
      {
        type: 'orderBy',
        fieldPath: 'createdAtTimestamp',
        directionStr: 'desc',
      },
    ];

    const result = await FirebaseFirestore.getCollection({
      reference: BITE_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          {
            type: 'where',
            fieldPath: 'userId',
            opStr: '==',
            value: trip.userId,
          },
          {
            type: 'where',
            fieldPath: 'createdAtTimestamp',
            opStr: '>=',
            value: fromTimestamp,
          },
          ...(toTimestamp === undefined
            ? []
            : [
                {
                  type: 'where' as const,
                  fieldPath: 'createdAtTimestamp',
                  opStr: '<=' as const,
                  value: toTimestamp,
                },
              ]),
        ],
      },
      queryConstraints: orderNewestFirst,
    });

    return result.snapshots.map((snapshot) => toBite(snapshot));
  }
}

/** Never writes `undefined`, which Firestore refuses. */
const toTripFields = ({ title, startDate, endDate }: TripDraft): TripDraft => ({
  title: title.trim(),
  startDate,
  ...(endDate ? { endDate } : {}),
});
