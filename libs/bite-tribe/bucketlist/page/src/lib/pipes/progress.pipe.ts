import { Pipe, PipeTransform } from '@angular/core';
import { Bucketlist } from 'model';
import { bucketlistProgress } from 'utils';

/**
 * The list's progress, from the helper the completion celebration uses. Pass
 * how many of its spots were tried, which the list does not store (#2500).
 */
@Pipe({ name: 'progress' })
export class ProgressPipe implements PipeTransform {
  transform(bucketlist: Bucketlist, triedSpots = 0): number {
    return bucketlistProgress(bucketlist, triedSpots);
  }
}
