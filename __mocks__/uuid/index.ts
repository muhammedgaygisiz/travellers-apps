import { randomUUID } from 'node:crypto';

// uuid 12+ ships only ES modules, which the unit tests' transform skips in
// node_modules (issue #2444). The code uses only `v4`; Node's randomUUID is
// the same RFC 9562 version 4 UUID. Specs that need a fixed id still
// override this with their own `jest.mock('uuid', ...)`.
export const v4 = (): string => randomUUID();
