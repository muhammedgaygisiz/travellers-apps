import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A timeline entry is declared twice, and the duplication is deliberate
 * (GitHub issue #2385).
 *
 * The triggers in `functions/users/timeline.ts` write it and the consumer app
 * reads it through `libs/bite-tribe-common/model`. The backend cannot reach the
 * library, for the reason `table-session-parity.spec.ts` gives, so the copy is
 * checked instead of trusted. A renamed field or subcollection on one side
 * alone is a timeline the app reads as empty, with every test still passing.
 *
 * Read as **text** rather than imported, like every other parity spec here.
 */

const WORKSPACE_ROOT = join(__dirname, '..', '..', '..', '..', '..');

const FUNCTIONS_FILE = join(
  __dirname,
  '..',
  'functions',
  'users',
  'timeline.ts',
);

const LIBRARY_FILE = join(
  WORKSPACE_ROOT,
  'libs',
  'bite-tribe-common',
  'model',
  'src',
  'lib',
  'timeline.ts',
);

const BOTH = [FUNCTIONS_FILE, LIBRARY_FILE];

const subcollectionOf = (file: string): string => {
  const value = /TIMELINE_SUBCOLLECTION = '([^']+)'/.exec(
    readFileSync(file, 'utf8'),
  );

  if (!value) {
    throw new Error(`No TIMELINE_SUBCOLLECTION declaration found in ${file}`);
  }

  return value[1];
};

/** The entry's fields as `name?: type`, comments and whitespace dropped. */
const entryFieldsOf = (file: string): string[] => {
  const body = /export interface TimelineEntry \{([\s\S]*?)\n\}/.exec(
    readFileSync(file, 'utf8'),
  );

  if (!body) {
    throw new Error(`No TimelineEntry declaration found in ${file}`);
  }

  return body[1]
    .replace(/\/\*\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, '').replace(/;$/, ''))
    .filter(Boolean);
};

describe('timeline parity', () => {
  it('names the same subcollection in both files', () => {
    for (const file of BOTH) {
      expect(subcollectionOf(file)).toBe('timeline');
    }
  });

  it('declares the same entry fields in both files', () => {
    expect(entryFieldsOf(LIBRARY_FILE)).toEqual(entryFieldsOf(FUNCTIONS_FILE));
    expect(entryFieldsOf(FUNCTIONS_FILE)).toContain('biteId:string');
  });
});
