import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WORKSPACE = join(__dirname, '..', '..', '..', '..', '..', '..', '..');

const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.angular', '__specs__']);

const templates = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);

    if (statSync(path).isDirectory()) {
      return SKIPPED_DIRS.has(entry) ? [] : templates(path);
    }

    return path.endsWith('.html') ? [path] : [];
  });

/** Every `src` expression a template binds: `[src]="…"` and `src="{{ … }}"`. */
const SRC_EXPRESSIONS = /\[src\]="([^"]*)"|\bsrc="\{\{([^}]*)\}\}"/g;

/**
 * A `src` read straight off a `.image` field, with no `imagePath` before it:
 * `[src]="bite.image"` is flagged, `[src]="bite.imagePath || bite.image"` is not.
 */
const readsImageDirectly = (template: string): boolean =>
  [...template.matchAll(SRC_EXPRESSIONS)]
    .map(([, bound, interpolated]) => (bound ?? interpolated).trim())
    .some(
      (expression) =>
        /\.image$/.test(expression) && !expression.includes('imagePath'),
    );

/**
 * Templates that show the legacy field on purpose: the admin migration lists
 * the Bites still carrying an `image` to move them to Storage.
 */
const ALLOWED = [
  'libs/bite-tribe-admin/migrations/page/src/lib/component/image-migration/image-migration.html',
];

/**
 * The Display Rule in `Architecture - Storage`: a photo is shown from
 * `imagePath || image`, through `biteImageSrc` or the `getImage` pipe. Every
 * Bite uploaded since the Storage migration saves `image` empty, so a
 * template that reads it directly shows a placeholder for all of them - the
 * home tribe rail did exactly that (GitHub issue #2468).
 */
describe('the Bite photo Display Rule', () => {
  it('no template binds a photo straight to `.image`', () => {
    const roots = [
      'libs',
      ...readdirSync(join(WORKSPACE, 'apps')).map((app) => `apps/${app}/src`),
    ].filter((dir) => {
      try {
        return statSync(join(WORKSPACE, dir)).isDirectory();
      } catch {
        return false;
      }
    });

    const offenders = roots
      .flatMap((dir) => templates(join(WORKSPACE, dir)))
      .map((file) => relative(WORKSPACE, file))
      .filter((file) => !ALLOWED.includes(file))
      .filter((file) =>
        readsImageDirectly(readFileSync(join(WORKSPACE, file), 'utf8')),
      );

    expect(offenders).toEqual([]);
  });
});
