import {useContext, useLayoutEffect, useRef, useState} from 'react';
import {navigate} from './routing';
import {MemberCache} from './useMemberFeed';
import {collectionPageSize} from './ShowMore';
import {defaultWatchlistFilters, type WatchlistFilters} from './watchlistSelection';

export interface WatchlistPosition {
  filters: WatchlistFilters;
  limit: number;
  expanded: boolean;
  path: string;
  poster: boolean;
  top: number;
  scrollY: number;
  width: number;
  focused: boolean;
}

function initialFilters(){
 const date=new URLSearchParams(window.location.search).get('available');
 return /^\d{4}-\d{2}-\d{2}$/.test(date??'')?{...defaultWatchlistFilters,availableDate:date}:defaultWatchlistFilters
}
export function useWatchlistPosition(loading: boolean) {
  const positions = useContext(MemberCache)?.watchlistPositions;
  const pending = useRef(positions?.get(window.history.state?.fxWatchlist));
  const [filters, setFilters] = useState(pending.current?.filters ?? initialFilters());
  const [limit, setLimit] = useState(pending.current?.limit ?? collectionPageSize);
  const [expanded, setExpanded] = useState(pending.current?.expanded ?? false);
  const results = useRef<HTMLDivElement>(null);

  function openTitle(link: HTMLAnchorElement) {
    if (!positions) return navigate(link.pathname);
    // Only an opaque key goes into browser history. Search terms and filters
    // live in this member's tab and are discarded on sign-out or country change.
    const key = crypto.randomUUID();
    positions.set(key, {
      filters, limit, expanded, path: link.pathname, poster: link.classList.contains('fx-poster-button'),
      top: link.getBoundingClientRect().top, scrollY: window.scrollY, width: window.innerWidth,
      focused: document.activeElement === link,
    });
    if (positions.size > 20) positions.delete(positions.keys().next().value!);
    window.history.replaceState({...window.history.state, fxWatchlist: key}, '');
    navigate(link.pathname, false, {fxWatchlist: key});
  }

  useLayoutEffect(() => {
    const saved = pending.current;
    if (!saved || loading || !results.current) return;
    // WebKit can apply its old pixel offset after popstate. Measure once the
    // browser finishes navigating, before painting the restored grid.
    const frame = window.requestAnimationFrame(() => {
      pending.current = undefined;
      const selector = saved.poster ? '.fx-poster-button' : '.fx-film-title';
      const link = results.current?.querySelector<HTMLAnchorElement>(`a${selector}[href="${saved.path}"]`);
      const rect = link?.getBoundingClientRect();
      // After rotation, centre the selected link in the new grid. If the title
      // was removed, let the browser clamp the original offset to the list.
      let top = saved.scrollY;
      if (rect?.height) {
        const offset = saved.width === window.innerWidth ? saved.top : (window.innerHeight - rect.height) / 2;
        top = window.scrollY + rect.top - offset;
      }
      window.scrollTo({top: Math.max(0, top), behavior: 'instant'});
      if (saved.focused) link?.focus({preventScroll: true});
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading]);

  function changeFilters(next: WatchlistFilters | ((previous: WatchlistFilters) => WatchlistFilters)) {
    setFilters(next);
    setLimit(collectionPageSize);
  }
  return {filters, setFilters: changeFilters, expanded, setExpanded, results, openTitle, limit,
    showMore: () => setLimit(value => value + collectionPageSize)};
}
