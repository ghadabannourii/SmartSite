import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  authThrottle,
  internalThrottle,
  refreshThrottle,
  strictThrottle,
} from './throttle.js';

describe('#QA — cablage des limites de throttling', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('utilise les valeurs par defaut sans configuration', () => {
    vi.stubEnv('THROTTLE_AUTH_LIMIT', undefined);
    vi.stubEnv('THROTTLE_LIMIT', undefined);
    vi.stubEnv('THROTTLE_TTL_SECONDS', undefined);

    expect(authThrottle().default).toEqual({ limit: 10, ttl: 60_000 });
    expect(strictThrottle().default.limit).toBe(5);
    expect(refreshThrottle().default.limit).toBe(30);
    expect(internalThrottle().default.limit).toBe(120);
  });

  it('honore les variables d environnement de la configuration', () => {
    vi.stubEnv('THROTTLE_AUTH_LIMIT', '100');
    vi.stubEnv('THROTTLE_LIMIT', '1000');
    vi.stubEnv('THROTTLE_TTL_SECONDS', '45');

    expect(authThrottle().default).toEqual({ limit: 100, ttl: 45_000 });
    expect(strictThrottle().default.limit).toBe(50);
    expect(refreshThrottle().default.limit).toBe(300);
    expect(internalThrottle().default.limit).toBe(1000);
  });

  it('ignore les valeurs invalides sans jamais desactiver la protection', () => {
    vi.stubEnv('THROTTLE_AUTH_LIMIT', '0');
    vi.stubEnv('THROTTLE_LIMIT', 'abc');

    expect(authThrottle().default.limit).toBe(10);
    expect(internalThrottle().default.limit).toBe(120);
  });
});
