import { expect, it } from 'vitest';
import { contractSuite } from './support.js';

/** Contract of AppKvRepository (adapters.kv). */
export function runKvContract(label, makeAdapters) {
  contractSuite(`AppKvRepository contract: ${label}`, makeAdapters, (use) => {
    it('returns null for an unknown key', () => {
      expect(use().adapters.kv.get('missing')).toBeNull();
    });

    it('stores and overwrites values', () => {
      const { kv } = use().adapters;
      kv.set('a', '1');
      kv.set('a', '2');
      kv.set('b', '');
      expect(kv.get('a')).toBe('2');
      expect(kv.get('b')).toBe('');
    });
  });
}

/** Contract of UnitOfWork (adapters.uow), observed through the kv repository. */
export function runUnitOfWorkContract(label, makeAdapters) {
  contractSuite(`UnitOfWork contract: ${label}`, makeAdapters, (use) => {
    it('returns the value of the function', () => {
      const { uow } = use().adapters;
      expect(uow.transaction(() => 42)).toBe(42);
    });

    it('commits what the function wrote', () => {
      const { uow, kv } = use().adapters;
      uow.transaction(() => kv.set('x', '1'));
      expect(kv.get('x')).toBe('1');
    });

    it('rolls back and rethrows when the function throws', () => {
      const { uow, kv } = use().adapters;
      expect(() =>
        uow.transaction(() => {
          kv.set('x', '1');
          throw new Error('boom');
        }),
      ).toThrow('boom');
      expect(kv.get('x')).toBeNull();
    });

    it('nests: an inner failure undoes only the inner work when the outer catches it', () => {
      const { uow, kv } = use().adapters;
      uow.transaction(() => {
        kv.set('outer', '1');
        expect(() =>
          uow.transaction(() => {
            kv.set('inner', '1');
            throw new Error('inner');
          }),
        ).toThrow('inner');
      });
      expect(kv.get('outer')).toBe('1');
      expect(kv.get('inner')).toBeNull();
    });

    it('undoes inner work when the outer function throws afterwards', () => {
      const { uow, kv } = use().adapters;
      expect(() =>
        uow.transaction(() => {
          uow.transaction(() => kv.set('inner', '1'));
          throw new Error('outer');
        }),
      ).toThrow('outer');
      expect(kv.get('inner')).toBeNull();
    });
  });
}
