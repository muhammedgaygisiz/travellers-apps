import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WORKSPACE = join(__dirname, '..', '..', '..', '..', '..', '..');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);

    if (statSync(path).isDirectory()) {
      return entry === 'node_modules' ? [] : sourceFiles(path);
    }

    return path.endsWith('.ts') && !path.includes('__specs__') ? [path] : [];
  });

const importersOf = (dirs: string[], library: string): string[] =>
  dirs
    .flatMap((dir) => sourceFiles(join(WORKSPACE, dir)))
    .filter((file) =>
      new RegExp(`from ['"]${library}['"]`).test(readFileSync(file, 'utf8')),
    )
    .map((file) => relative(WORKSPACE, file));

/**
 * The business, admin and creator apps load this library, so it holds only
 * the effects every app runs. A celebration registered here fired in all of
 * them (GitHub issue #2427); the consumer app's own effects live in
 * `bite-tribe/consumer-store`, which only the consumer shell registers.
 */
describe('the effects every app runs', () => {
  it('celebrate nothing', () => {
    expect(importersOf(['libs/bite-tribe/store/src'], 'celebration')).toEqual(
      [],
    );
  });

  it('are never joined by the consumer effects in a tool app', () => {
    const toolApps = [
      'apps/bite-tribe-business/src',
      'apps/bite-tribe-admin/src',
      'apps/bite-tribe-creator/src',
      'libs/bite-tribe-business',
      'libs/bite-tribe-admin',
      'libs/bite-tribe-creator',
      'libs/bite-tribe/store/src',
    ];

    expect(importersOf(toolApps, 'bite-tribe/consumer-store')).toEqual([]);
  });
});
