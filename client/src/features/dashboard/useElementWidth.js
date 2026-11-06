import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Width of an element in CSS pixels, kept up to date with a ResizeObserver. Charts are drawn at the real
 * container width so their 12 px axis text stays 12 px (DESIGN.md §4.7).
 * @param {number} [fallback]  used before the first measurement and where layout does not exist (jsdom)
 * @returns {[import('react').RefObject<HTMLElement|null>, number]}
 */
export function useElementWidth(fallback = 600) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const measure = () => {
      const w = Math.round(node.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
