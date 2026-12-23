import {useSession} from './auth';
import {SessionChanged} from './api';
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

const requestSignal = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(15000)]);

export function useWatchlistLibrary(user: Account | null, revision: number, preferDetails: boolean) {
  const {api} = useSession();
  // Keep the same snapshot across navigation. The first route determines
  // whether this load needs metadata as well as membership.
  const key = `library:${user?.externalId}:${user?.id}:${revision}`;
  const result = useLoad<Snapshot>(key, async signal => {
    if (!user) return {items: []};
    if (!preferDetails) return {items: await api.watchlist(user.id, requestSignal(signal))};
    try {
      const items = await api.watchlistDetails(user.externalId, user.id, requestSignal(signal));
      return {items, details: 'included'};
    } catch (error) {
      if (signal.aborted || error instanceof SessionChanged) throw error;
      // Keep saved titles usable if optional metadata cannot be supplied.
      const items = await api.watchlist(user.id, requestSignal(signal));
      return {items, details: 'unavailable', detailError: errorMessage(error)};
    }
  });
  return {
    loading: result.loading, error: result.error, retry: result.retry,
    data: result.data?.items, detailError: result.data?.detailError,
    details: result.data ? result.data.details : 'pending' as const,
    applyDetails: (items: Film[]) => result.updateData(snapshot => ({
      items: mergeWatchlistDetails(snapshot.items, items), details: 'included',
    })),
    remove: (film: Film) => result.updateData(snapshot => ({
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
