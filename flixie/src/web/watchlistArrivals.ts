import type { FlixieApi } from './api';
import { object, list, text, type Account, type Film } from './models';
export async function watchlistArrivals(
  api: FlixieApi,
  user: Account,
  items: Film[],
  mode: 'cinema' | 'services',
  signal: AbortSignal,
) {
  const movies = items.filter((f) => f.kind === 'movie').map((f) => f.id),
    ids = new Set<number>();
  let unknown = 0,
    needsServices = false;
  // The regional lookup accepts four saved films at a time.
  for (let i = 0; i < movies.length; i += 4) {
    signal.throwIfAborted();
    api.assertIdentity(user.externalId);
    const movieIds = movies.slice(i, i + 4);
    const response = object(
      await api.request('/users/me/watchlist-opportunities', {
        method: 'POST',
        body: { movieIds },
        signal,
      }),
    );
    if (!Array.isArray(response.items)) throw Error('Could not check new releases.');
    if (mode === 'services' && response.servicesConfigured === false) {
      needsServices = true;
      break;
    }
    const rows = response.items.map(object);
    for (const id of movieIds) {
      const row = rows.find((r) => r.movieId === id);
      if (!row || (mode === 'cinema' ? row.cinemaChecked !== true : typeof row.onServices !== 'boolean')) {
        unknown++;
        continue;
      }
      if (mode === 'cinema' ? !!text(row.cinemaDate) : list(row.recentProviders).length > 0) ids.add(id);
    }
  }
  return { ids, needsServices, unknown };
}
