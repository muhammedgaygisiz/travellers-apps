import { TextDecoder, TextEncoder } from 'util';
import { setupZonelessTestEnv } from '../../../../../tools/vitest/setup-env/zoneless';

setupZonelessTestEnv();

Object.assign(global, { TextDecoder, TextEncoder });
