import { navigate } from '../router/hashLocation.js';
import { tourStore } from './store.js';

/**
 * Starts the guided tour from anywhere (Settings, the novelty toast, /welcome). It goes Home first because the
 * tour also points at the plan and the weekly challenges, which only exist there.
 */
export function startGuidedTour() {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  if (hash !== '' && hash !== '#' && hash !== '#/') navigate('/');
  tourStore.start();
}
