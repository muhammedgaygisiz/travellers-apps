import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { namesRestaurant } from '../functions/shared/utils/restaurant-name-match';

/**
 * Which Bites name a restaurant is decided twice (GitHub issue #2346), for the
 * reason `currency-by-region-parity.spec.ts` gives: the Functions project
 * cannot import `libs/common/utils`. The consumer restaurant page and the
 * owner's dashboard count a fixed restaurant's Bites by the library rule, and
 * `listUnlinkedBitesForRestaurant` offers a mobile vendor's owner the unlinked
 * Bites the Functions copy finds. A difference would offer Bites the rule
 * would never have counted for the place, or hide ones it would.
 *
 * Read as text, because the library is outside this project's `rootDir`.
 */

const WORKSPACE_ROOT = join(__dirname, '..', '..', '..', '..', '..');
const LIBRARY = join(WORKSPACE_ROOT, 'libs', 'common', 'utils', 'src', 'lib');
const FUNCTIONS_COPY = join(
  __dirname,
  '..',
  'functions',
  'shared',
  'utils',
  'restaurant-name-match.ts',
);

const flatten = (text: string): string => text.replace(/\s+/g, ' ').trim();

const declarationIn = (file: string, name: string): string => {
  const source = readFileSync(file, 'utf8');
  const declaration = new RegExp(
    `export const ${name}[\\s\\S]*?;[^\\n]*\\n`,
  ).exec(source);

  if (!declaration) {
    throw new Error(`No ${name} declaration found in ${file}`);
  }

  return flatten(declaration[0]);
};

const thresholdIn = (file: string): string => {
  const threshold = /const FUZZY_THRESHOLD = ([\d.]+);/.exec(
    readFileSync(file, 'utf8'),
  );

  if (!threshold) {
    throw new Error(`No FUZZY_THRESHOLD found in ${file}`);
  }

  return threshold[1];
};

describe('restaurant name match parity', () => {
  it('declares the same normalize in the library and in Functions', () => {
    expect(declarationIn(FUNCTIONS_COPY, 'normalize')).toBe(
      declarationIn(join(LIBRARY, 'normalize.ts'), 'normalize'),
    );
  });

  it('declares the same getSimilarityScore in the library and in Functions', () => {
    expect(declarationIn(FUNCTIONS_COPY, 'getSimilarityScore')).toBe(
      declarationIn(
        join(LIBRARY, 'get-similarity-score.ts'),
        'getSimilarityScore',
      ),
    );
  });

  it('uses the same fuzzy threshold in the library and in Functions', () => {
    expect(thresholdIn(FUNCTIONS_COPY)).toBe(
      thresholdIn(join(LIBRARY, 'get-similarity-score.ts')),
    );
  });

  it('uses the fast-fuzzy version the workspace uses', () => {
    const versionIn = (packageJson: string): string =>
      JSON.parse(readFileSync(packageJson, 'utf8')).dependencies['fast-fuzzy'];

    expect(versionIn(join(__dirname, '..', '..', 'package.json'))).toBe(
      versionIn(join(WORKSPACE_ROOT, 'package.json')),
    );
  });
});

describe('namesRestaurant', () => {
  it.each([
    ['Bánh Mì Bike', 'Banh Mi Bike'],
    ['banh mi bike!', 'Bánh Mì Bike'],
    ['Banh Mi', 'Banh Mi Bike Saigon'],
  ])('finds %p naming %p', (place, name) => {
    expect(namesRestaurant(place, name)).toBe(true);
  });

  it.each([
    ['Pho 24', 'Banh Mi Bike'],
    ['', 'Banh Mi Bike'],
    ['Banh Mi Bike', ''],
    [undefined, 'Banh Mi Bike'],
  ])('does not find %p naming %p', (place, name) => {
    expect(namesRestaurant(place, name)).toBe(false);
  });
});
