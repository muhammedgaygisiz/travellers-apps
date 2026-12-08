// Runs a Capacitor CLI command for one of the native app projects (issue 2443).
//
//   node tools/cap.mjs <projectRoot> <capacitor command...>
//   e.g. node tools/cap.mjs apps/bite-tribe-android sync android
//
// The `cap`, `sync`, `run`, ... targets of bite-tribe-ios and bite-tribe-android
// call this through `nx:run-commands`; `--cmd` on the command line replaces the
// target's default command, as it did with `@nxext/capacitor:cap`:
//
//   npx nx run bite-tribe-android:run --cmd="run android --target <serial>"
//
// It does what that executor did, which Nx 24 left behind:
//   1. `npm install` in the project root. Its package.json links every
//      Capacitor plugin from the workspace node_modules, and the CLI reads the
//      plugin list from there.
//   2. `cap <command>` in the project root, with the workspace's @capacitor/cli.
//   3. Remove the project's node_modules again, so the linked copies never
//      reach a build or the editor's module resolution.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [projectRoot, ...capArgs] = process.argv.slice(2);
if (!projectRoot || !existsSync(join(projectRoot, 'capacitor.config.ts'))) {
  console.error('Usage: node tools/cap.mjs <projectRoot> <capacitor command>');
  process.exit(1);
}

const cwd = resolve(projectRoot);
const run = (command, args) =>
  spawnSync(command, args, { cwd, stdio: 'inherit' }).status ?? 1;

let status = run('npm', ['install']);
if (status === 0) {
  status = run('npx', ['cap', ...(capArgs.length ? capArgs : ['--help'])]);
}
rmSync(join(cwd, 'node_modules'), { recursive: true, force: true });
process.exit(status);
