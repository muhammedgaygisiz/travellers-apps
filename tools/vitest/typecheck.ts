import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import type { TestProject } from 'vitest/node';

const tsc = resolve(import.meta.dirname, '../../node_modules/.bin/tsc');

/**
 * Type-checks a project's specs before they run (issue #2507).
 *
 * Under Jest, five projects ran their specs through plain `ts-jest` without
 * `isolatedModules`, which type-checks every spec, so a type error failed the
 * run. Some depend on it: the `model` specs are compile-time assertions with
 * nothing to check at run time. The projects on `jest-preset-angular` were not
 * type-checked. Vitest only strips types, so those five projects pass
 * `typecheck: true` to the preset and keep the check.
 */
export default function typecheck(project: TestProject): void {
  const tsconfig = join(project.config.root, 'tsconfig.spec.json');
  try {
    execFileSync(tsc, ['--noEmit', '-p', tsconfig], { encoding: 'utf8' });
  } catch (error) {
    const { stdout } = error as { stdout?: string };
    throw new Error(`Type errors in ${tsconfig}:\n${stdout ?? String(error)}`, {
      cause: error,
    });
  }
}
