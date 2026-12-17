import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  SHARE_IMAGE_CANVAS_STYLES,
  SHARE_IMAGE_CANVAS_TEMPLATE,
  ShareImageCanvas,
} from '../share-image-canvas';
import {
  drawYearRecapImage,
  type YearRecapImageAssets,
} from './draw-year-recap-image';
import type { YearRecapImageContent } from './year-recap-image-content';

/** The share image of one slide of the year-end recap (GitHub issue #2539). */
@Component({
  selector: 'bt-year-recap-image',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: SHARE_IMAGE_CANVAS_TEMPLATE,
  styles: SHARE_IMAGE_CANVAS_STYLES,
})
export class YearRecapImageComponent extends ShareImageCanvas {
  readonly content = input.required<YearRecapImageContent>();
  readonly assets = input.required<YearRecapImageAssets>();

  protected override draw(ctx: CanvasRenderingContext2D): void {
    drawYearRecapImage(ctx, this.content(), this.assets(), this.format());
  }
}
