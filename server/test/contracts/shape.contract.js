import { expect, it } from 'vitest';
import { PORT_METHODS, SYNC_ADAPTER_KEYS } from '../../src/ports/index.js';
import { contractSuite } from './support.js';

/** Every port of `Adapters` exposes exactly the methods that PORT_METHODS lists, as functions. */
export function runPortShapeContract(label, makeAdapters) {
  contractSuite(`Adapters shape contract: ${label}`, makeAdapters, (use) => {
    it('has an entry for every synchronous port and nothing else', () => {
      expect(Object.keys(use().adapters).sort()).toEqual([...SYNC_ADAPTER_KEYS].sort());
    });

    it.each(SYNC_ADAPTER_KEYS)('%s exposes all its methods', (key) => {
      const port = use().adapters[key];
      for (const method of PORT_METHODS[key]) expect(typeof port[method], `${key}.${method}`).toBe('function');
    });

    it.each(SYNC_ADAPTER_KEYS)('%s exposes no method outside the port', (key) => {
      const port = use().adapters[key];
      expect(Object.keys(port).sort()).toEqual([...PORT_METHODS[key]].sort());
    });
  });
}
