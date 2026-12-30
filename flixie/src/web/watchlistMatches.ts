import type { FlixieApi } from './api';
import { object, list, text, type Film, type Account } from './models';
import type { WatchlistFilters } from './watchlistSelection';
import { matchesSavedProvider, providerOffers, type SavedProvider } from './watchProviders';

export const titleKey = (film: Film) => film.kind + ':' + film.id;
export async function watchlistFriends(api: FlixieApi, titles: Film[], signal: AbortSignal) {
  const watched = new Set<string>(),
    recommended = new Set<string>();
  for (const kind of ['movie', 'show'] as const) {
    const ids = titles.filter((f) => f.kind === kind).map((f) => f.id);
    for (let start = 0; start < ids.length; start += 25) {
      signal.throwIfAborted();
      const part = ids.slice(start, start + 25);
      const result = object(
        await api.request('/' + kind + 's/friend-recommendations', {
          method: 'POST',
          body: { [kind + 'Ids']: part },
          signal,
        }),
      );
      if (!Array.isArray(result.items)) throw Error('Friend activity could not be checked.');
      for (const r of result.items) {
        const item = object(r),
          id = Number(item[kind + 'Id']);
        if (!part.includes(id)) continue;
        for (const f of list(item.friends).map(object)) {
          if (f.watched === true || (f.watched == null && typeof f.rating === 'number'))
            watched.add(kind + ':' + id);
          if (f.recommends === true) recommended.add(kind + ':' + id);
        }
      }
    }
  }
  return { watched, recommended };
}
export async function acceptedSuggestions(api: FlixieApi, signal: AbortSignal) {
  const senders = new Map<string, { name: string; keys: Set<string> }>(),
    seen = new Set<string>();
  let cursor = '';
  do {
    signal.throwIfAborted();
    const result = object(
      await api.request(
        '/users/me/close-friends/recommendations' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
        { signal },
      ),
    );
    if (!Array.isArray(result.items)) throw Error('Couldn’t check recommendations.');
    for (const row of result.items.map(object)) {
      const sender = object(row.sender),
        id = text(sender.id);
      if (row.status !== 'accepted' || row.isCloseFriend === false || !id) continue;
      const found = senders.get(id) ?? { name: text(sender.username), keys: new Set<string>() };
      found.keys.add(text(row.type) + ':' + object(row.title).id);
      senders.set(id, found);
    }
    cursor = text(result.nextCursor);
    if (seen.has(cursor)) throw Error('Couldn’t finish checking recommendations.');
    seen.add(cursor);
  } while (cursor);
  return senders;
}
export async function watchlistServices(api: FlixieApi, user: Account, titles: Film[], signal: AbortSignal) {
  const saved = await api.savedProviders(user.id, signal);
  const options = new Map<string, ReturnType<typeof providerOffers>>();
  let next = 0,
    failed = 0;
  async function work() {
    while (next < titles.length) {
      signal.throwIfAborted();
      const item = titles[next++];
      try {
        options.set(titleKey(item), providerOffers(await api.options(item, user.country, signal), item));
      } catch (e) {
        if (signal.aborted) throw e;
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, work));
  return { saved, options, failed };
}
export function serviceMatch(
  offers: ReturnType<typeof providerOffers>,
  saved: SavedProvider[],
  filters: WatchlistFilters,
) {
  return offers.some(
    (o) =>
      (o.kinds.includes('stream') || (filters.includeRentals && o.kinds.includes('rent'))) &&
      (filters.service === 'mine' ? matchesSavedProvider(o, saved) : filters.providers?.includes(o.id)),
  );
}
