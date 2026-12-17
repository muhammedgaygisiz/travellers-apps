import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Which city a Bite counts for is decided twice (GitHub issue #2537): on the
 * device for the member's own year, by `year-recap.ts` in
 * `libs/bite-tribe-common/model`, and here for the tribe's totals. The backend
 * cannot reach the library, for the reason `table-session-parity.spec.ts`
 * gives, so the copy is checked instead of trusted. If they drift, a member
 * could see more cities of their own than the whole tribe has.
 *
 * Read as **text** rather than imported, like every other parity spec here.
 */

const WORKSPACE_ROOT = join(__dirname, '..', '..', '..', '..', '..');

const FUNCTIONS_FILE = join(
  __dirname,
  '..',
  'functions',
  'shared',
  'utils',
  'year-recap.ts',
);

const LIBRARY_FILE = join(
  WORKSPACE_ROOT,
  'libs',
  'bite-tribe-common',
  'model',
  'src',
  'lib',
  'year-recap.ts',
);

const cityKeyOf = (file: string): string => {
  const declaration = /export const yearRecapCityKey = ([\s\S]*?)\n};\n/.exec(
    readFileSync(file, 'utf8'),
  );

  if (!declaration) {
    throw new Error(`No yearRecapCityKey declaration found in ${file}`);
  }

  return declaration[1].replace(/\s+/g, ' ').trim();
};

describe('year recap parity', () => {
  it('declares yearRecapCityKey identically in both files', () => {
    expect(cityKeyOf(FUNCTIONS_FILE)).toBe(cityKeyOf(LIBRARY_FILE));
  });
});
