import { useEffect, useRef, useState } from 'react';

export const SKELETON_DELAY_MS = 300;
export const SKELETON_MIN_MS = 400;

/**
 * Decides when to render a skeleton (DESIGN.md §7.1): only if loading lasts more than 300 ms,
 * and then for at least 400 ms so it never flashes. Use: `const showSkeleton = useSkeletonGate(isPending)`.
 * @param {boolean} loading
 * @returns {boolean}
 */
export function useSkeletonGate(loading) {
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (loading) {
      const timer = setTimeout(() => {
        shownAt.current = Date.now();
        setVisible(true);
      }, SKELETON_DELAY_MS);
      return () => clearTimeout(timer);
    }
    if (!shownAt.current) return undefined;
    const remaining = SKELETON_MIN_MS - (Date.now() - shownAt.current);
    if (remaining <= 0) {
      shownAt.current = 0;
      setVisible(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      shownAt.current = 0;
      setVisible(false);
    }, remaining);
    return () => clearTimeout(timer);
  }, [loading]);

  return visible;
}
