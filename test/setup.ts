import { beforeEach } from 'vitest';
import { resetLock } from '../src/core/lock';

// The lockout is shared by all blocks; each test starts unlocked.
beforeEach(() => resetLock());
