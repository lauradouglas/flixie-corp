import { useLayoutEffect, useRef } from 'react';

export const collectionPageSize = 24;

/** Reveal more articles in place. Keyboard users continue at the first new title. */
export function ShowMore({ controls, label, limit, total, onMore, busy = false, hasMore = limit < total }: {
  controls: string; label: string; limit: number; total: number; onMore: () => void; busy?: boolean; hasMore?: boolean;
}) {
  const focusIndex = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (focusIndex.current === null) return;
    const articles = document.getElementById(controls)?.getElementsByTagName('article');
    articles?.[focusIndex.current]?.querySelector('a')?.focus();
    focusIndex.current = null;
  }, [controls, limit]);
  if (!hasMore) return null;
  return <div className="fx-list-more">
    <span className="fx-small fx-muted" role="status">Showing {limit} of {total}</span>
    <button type="button" className="fx-button" aria-controls={controls} disabled={busy} onClick={event => {
      if (event.detail === 0) focusIndex.current = limit;
      onMore();
    }}>{busy ? 'Loading…' : label}</button>
  </div>;
}
