import { angularVitestConfig } from '../../../tools/vitest/angular.preset.mts';

export default angularVitestConfig(import.meta.dirname, { typecheck: true });
