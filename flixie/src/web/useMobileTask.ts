import {useSyncExternalStore} from 'react';
import {mobileTaskQuery} from './mobileTaskViewport';

function subscribe(update: () => void) {
  const media = window.matchMedia?.(mobileTaskQuery);
  media?.addEventListener('change', update);
  return () => media?.removeEventListener('change', update);
}

export function useMobileTask() {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(mobileTaskQuery).matches ?? false, () => false);
}
