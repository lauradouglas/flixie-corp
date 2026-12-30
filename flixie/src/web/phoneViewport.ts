import { useSyncExternalStore } from 'react';

// Match the site's mobile navigation, including phones rotated to landscape.
const query = '(max-width:680px), (max-width:960px) and (max-height:500px)';
const current = () => Boolean(window.matchMedia?.(query)?.matches);
function subscribe(update: () => void) {
  const media = window.matchMedia?.(query);
  media?.addEventListener?.('change', update);
  return () => media?.removeEventListener?.('change', update);
}
export function usePhoneViewport() {
  return useSyncExternalStore(subscribe, current, () => false);
}
