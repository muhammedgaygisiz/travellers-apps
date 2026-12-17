import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { biteImageSrc } from 'bite-tribe-common/bite';
import type { Bite } from 'model';

/**
 * A Bite's photo, filling whatever box its host is given. A photo that cannot
 * be loaded leaves the box in the slide's own tone rather than a broken image.
 */
@Component({
  selector: 'bt-year-recap-photo',
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" alt="" draggable="false" (error)="failed.set(true)" />
    }
  `,
  styles: `
    :host {
      display: block;
      overflow: hidden;
      background: color-mix(in srgb, currentColor 14%, transparent);
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearRecapPhotoComponent {
  readonly bite = input.required<Bite>();

  protected readonly failed = signal(false);
  protected readonly src = computed(() => biteImageSrc(this.bite()));
}
