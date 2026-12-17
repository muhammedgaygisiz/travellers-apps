import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  drawShareImage,
  SHARE_IMAGE_FONT_FAMILY,
  type ShareImageAssets,
} from '../draw-share-image';
import {
  SHARE_IMAGE_CANVAS_STYLES,
  SHARE_IMAGE_CANVAS_TEMPLATE,
  ShareImageCanvas,
} from '../share-image-canvas';
import type { ShareImageContent } from '../share-image-content';
import {
  DEFAULT_SHARE_IMAGE_STYLE,
  type ShareImageStyle,
} from '../share-image-style';

/** The share image of one Bite. */
@Component({
  selector: 'bt-share-image-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: SHARE_IMAGE_CANVAS_TEMPLATE,
  styles: SHARE_IMAGE_CANVAS_STYLES,
})
export class ShareImagePreviewComponent extends ShareImageCanvas {
  readonly content = input.required<ShareImageContent>();
  readonly photo = input<ShareImageAssets['photo']>();
  readonly logo = input<ShareImageAssets['logo']>();
  readonly fontFamily = input(SHARE_IMAGE_FONT_FAMILY);
  /** The layout and colours to draw in. */
  readonly imageStyle = input<ShareImageStyle>(DEFAULT_SHARE_IMAGE_STYLE);

  protected override draw(ctx: CanvasRenderingContext2D): void {
    drawShareImage(
      ctx,
      this.content(),
      { photo: this.photo(), logo: this.logo() },
      this.format(),
      this.fontFamily(),
      this.imageStyle(),
    );
  }
}
