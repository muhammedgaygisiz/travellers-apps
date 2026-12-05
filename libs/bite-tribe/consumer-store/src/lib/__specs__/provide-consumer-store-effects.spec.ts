import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WORKSPACE = join(__dirname, '..', '..', '..', '..', '..', '..');

/**
 * The consumer app runs the shared effects and its own. Only its shell may
 * register this library (GitHub issue #2427), and it has to, or the consumer
 * app loses its feed, likes, reviews, bucket lists, trips and celebrations.
 */
describe('provideConsumerStoreEffects', () => {
  it('is registered by the consumer shell next to the shared store', () => {
    const shell = readFileSync(
      join(
        WORKSPACE,
        'libs/bite-tribe/shell/src/lib/provide-bite-tribe-shell.ts',
      ),
      'utf8',
    );

    expect(shell).toMatch(
      /provideBiteTribeStore\(environment\),\s*provideConsumerStoreEffects\(\),/,
    );
  });
});
