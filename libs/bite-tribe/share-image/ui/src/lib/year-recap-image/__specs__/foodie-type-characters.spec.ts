import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOODIE_TYPE_CHARACTERS } from '../year-recap-image-content';

const ASSETS = join(__dirname, '../../../../../../../../apps/bite-tribe/src');

/** The closed outline of the bitten cookie, which every character starts from. */
const COOKIE = /<path d="M500 237A340 340 0 1 0 684 560[^"]*Z" fill="#F8B850"/;

describe('FOODIE_TYPE_CHARACTERS', () => {
  const files = Object.entries(FOODIE_TYPE_CHARACTERS).map(
    ([type, src]) => [type, readFileSync(join(ASSETS, src), 'utf8')] as const,
  );

  it('draws the same cookie on the same canvas for every type', () => {
    const viewBoxes = files.map(([, svg]) => /viewBox="[^"]+"/.exec(svg)?.[0]);
    const cookies = files.map(([, svg]) => COOKIE.exec(svg)?.[0]);

    expect(cookies[0]).toBeDefined();
    expect(new Set(viewBoxes).size).toBe(1);
    expect(new Set(cookies).size).toBe(1);
  });

  // Android's WebView leaves out the masked parts of a scaled SVG (#1805).
  it.each(files)('draws a %s with plain paths alone', (_type, svg) => {
    expect(svg).not.toMatch(/<(mask|clipPath|image|pattern|filter)\b/);
  });
});
