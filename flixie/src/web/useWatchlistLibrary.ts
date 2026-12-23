import {useEffect, useMemo} from 'react';
import {useSession} from './auth';
import {accessLost, feed, useMemberFeed} from './useMemberFeed';
import {errorMessage, useLoad} from './hooks';
import type {Account, Film} from './models';
import {mergeWatchlistDetails} from './watchlistSelection';

interface Snapshot {
  items: Film[];
  // Absent when the first page needed membership only.
  details?: 'included' | 'unavailable';
  detailError?: string;
}

export interface WatchlistLibrary {
  data?: Film[];
  loading: boolean;
  error: string;
  retry: () => void;
  details?: Snapshot['details'] | 'pending';
  detailError?: string;
  applyDetails?: (items: Film[]) => void;
}

const watchlistFreshMs = 60_000;
const requestSignal = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(15000)]);

export function useWatchlistLibrary(user: Account | null, owner: string, revision: number, onWatchlist: boolean, onHome: boolean) {
  const {api} = useSession();
  // Shared by the header and every page, including routes outside the member gate.
  const slot = useMemo(() => feed<Snapshot>(), [owner]);
  const result = useMemberFeed<Snapshot>(slot, owner, async signal => {
    if (!user) return {items: []};
    if (!onHome && !onWatchlist && !slot.snapshot?.data.details) return {items: await api.watchlist(user.id, requestSignal(signal))};
    try {
      const items = await api.watchlistDetails(user.externalId, user.id, requestSignal(signal));
      return {items, details: 'included'};
    } catch (error) {
      if (signal.aborted || accessLost(error) || slot.snapshot?.data.details === 'included') throw error;
      // Keep saved titles usable if optional metadata cannot be supplied.
      const items = await api.watchlist(user.id, requestSignal(signal));
      return {items, details: 'unavailable', detailError: errorMessage(error)};
    }
  }, revision);
  // A quick tab switch reuses the detailed read. Revisit an older list quietly
  // so saves on a second device appear without polling or a second initial read.
  useEffect(() => {
    if (onWatchlist && slot.snapshot?.data.details && Date.now() - slot.snapshot.savedAt >= watchlistFreshMs
      && !result.loading && !result.refreshing) result.retry();
  }, [onWatchlist, slot]);

  function update(updateSnapshot: (snapshot: Snapshot) => Snapshot) {
    if (!slot.snapshot) return;
    const data = updateSnapshot(slot.snapshot.data);
    slot.snapshot = {...slot.snapshot, data};
    result.updateData(() => data);
  }
  return {
    refreshing: result.refreshing,
    loading: result.loading, error: result.error, retry: result.retry,
    data: result.data?.items, detailError: result.data?.detailError,
    details: result.data?.details ?? (!result.data || result.refreshing ? 'pending' as const : undefined),
    applyDetails: (items: Film[]) => update(snapshot => ({
      items: mergeWatchlistDetails(snapshot.items, items), details: 'included',
    })),
    remove: (film: Film) => update(snapshot => ({
      ...snapshot, items: snapshot.items.filter(item => item.id !== film.id || item.kind !== film.kind),
    })),
  };
}

export function useWatchlistItems(library: WatchlistLibrary, user: Account | null, revision: number) {
  const {api} = useSession();
  // A visitor arriving from a title page may already have basic membership.
  // Enrich just those saved titles, never reintroducing a removed item.
  const upgrade = useLoad(`library-details:${user?.externalId}:${user?.id}:${revision}:${library.details}`,
    async signal => {
      if (!user || library.details) return null;
      const items = await api.watchlistDetails(user.externalId, user.id, requestSignal(signal));
      if (!signal.aborted) library.applyDetails?.(items);
      return items;
    });
  const items = library.data ?? [];
  if (library.details) return {items, ready: library.details === 'included',
    loading: library.loading, error: library.detailError, retry: library.retry};
  return {items: mergeWatchlistDetails(items, upgrade.data ?? []), ready: upgrade.data != null,
    loading: upgrade.loading, error: upgrade.error, retry: upgrade.retry};
}
