import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The blog post model and its checks are written twice, and the duplication
 * is deliberate (GitHub issue #2400).
 *
 * The creator app validates a draft through `libs/bite-tribe-common/model`,
 * and `publishBlogPost` validates it again through the copy in
 * `functions/shared/model`. The backend cannot reach the library, for the
 * reason `table-session-parity.spec.ts` gives. A rule changed on one side
 * alone is an editor that saves what publishing refuses, or a publish that
 * lets through what the editor was meant to keep out.
 *
 * Read as **text** rather than imported, like every other parity spec here.
 * The section between the `blog-post-shared` markers must be identical.
 */

const WORKSPACE_ROOT = join(__dirname, '..', '..', '..', '..', '..');

const FUNCTIONS_FILE = join(
  __dirname,
  '..',
  'functions',
  'shared',
  'model',
  'blog-post.ts',
);

const LIBRARY_FILE = join(
  WORKSPACE_ROOT,
  'libs',
  'bite-tribe-common',
  'model',
  'src',
  'lib',
  'blog-post.ts',
);

const sharedSectionOf = (file: string): string => {
  const source = readFileSync(file, 'utf8');
  const section =
    /\/\/ <blog-post-shared>\n([\s\S]*?)\/\/ <\/blog-post-shared>/.exec(source);

  if (!section) {
    throw new Error(`No blog-post-shared section found in ${file}`);
  }

  return section[1];
};

describe('blog post parity', () => {
  it('keeps the shared section of both files identical', () => {
    expect(sharedSectionOf(FUNCTIONS_FILE)).toBe(sharedSectionOf(LIBRARY_FILE));
  });

  it('shares the checks, not only the types', () => {
    const shared = sharedSectionOf(LIBRARY_FILE);

    for (const name of [
      'parseRichText',
      'parseBlogBlocks',
      'parseBlogTitle',
      'slugifyBlogTitle',
      'numberedBlogSlug',
    ]) {
      expect(shared).toContain(`export const ${name} =`);
    }
  });
});
