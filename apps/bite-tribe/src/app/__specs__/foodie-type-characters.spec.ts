import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CHARACTERS = join(__dirname, '..', '..', 'assets', 'characters');

/** The closed outline of the bitten cookie, which every character starts from. */
const COOKIE = /<path d="M500 237A340 340 0 1 0 684 560[^"]*Z" fill="#F8B850"/;

/**
 * The characters of the year-end recap's foodie types (GitHub issue #2541). The
 * check is here because the app owns the files: in a library, Nx would answer
 * from its cache after a change to them.
 */
describe('foodie type characters', () => {
  const files = readdirSync(CHARACTERS)
    .filter((file) => /^foodie-.*\.svg$/.test(file))
    .map(
      (file) => [file, readFileSync(join(CHARACTERS, file), 'utf8')] as const,
    );

  it('have the same cookie on the same canvas', () => {
    const viewBoxes = files.map(([, svg]) => /viewBox="[^"]+"/.exec(svg)?.[0]);
    const cookies = files.map(([, svg]) => COOKIE.exec(svg)?.[0]);

    expect(files).toHaveLength(4);
    expect(cookies[0]).toBeDefined();
    expect(new Set(viewBoxes).size).toBe(1);
    expect(new Set(cookies).size).toBe(1);
  });

  // Android's WebView leaves out the masked parts of a scaled SVG (#1805).
  it.each(files)('%s has plain paths alone', (_file, svg) => {
    expect(svg).not.toMatch(/<(mask|clipPath|image|pattern|filter)\b/);
  });
});
