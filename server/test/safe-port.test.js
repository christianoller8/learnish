import { describe, expect, it } from 'vitest';
import { FETCH_BLOCKED_PORTS, safePort } from './safe-port.js';

describe('safePort', () => {
  it('returns a port outside the Fetch blocklist, many times over', async () => {
    for (let i = 0; i < 20; i += 1) {
      const port = await safePort();
      expect(port).toBeGreaterThan(0);
      expect(FETCH_BLOCKED_PORTS.has(port)).toBe(false);
    }
  });

  it('blocks the ports that fetch really refuses', async () => {
    for (const port of [6000, 6667, 10080, 4045]) {
      await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow(/bad port|fetch failed/);
      expect(FETCH_BLOCKED_PORTS.has(port)).toBe(true);
    }
  });
});
