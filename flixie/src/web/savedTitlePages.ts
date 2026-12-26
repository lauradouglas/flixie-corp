import {collectionPages, watchlistFields} from './collectionPages';
import {mediaKey, object, watchlist, type Film, type JsonObject} from './models';

const unavailable = 'Watchlist filter details are not available yet. Please try again later.';
const incomplete = 'Your full Watchlist could not be loaded. Please try again.';

function completeList(raw: JsonObject, owner: string) {
  if (raw.detailsIncluded !== true || raw.nextCursor != null ||
      ('ownerId' in raw && raw.ownerId !== owner)) throw new Error(unavailable);
  const movies = raw.movieWatchlistWithWatchedStatus ?? raw.movieWatchlist;
  const shows = raw.showWatchlistWithWatchedStatus ?? raw.showWatchlist;
  if (!Array.isArray(movies) || !Array.isArray(shows)) throw new Error(incomplete);
  for (const rows of [movies, shows]) {
    for (const item of rows) {
      const {userId} = object(item);
      if (userId != null && userId !== owner) throw new Error(incomplete);
    }
  }
  return watchlist(raw);
}

function continuation(value: unknown, cursors: Set<string>): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || !value.trim() || cursors.has(value)) throw new Error(incomplete);
  cursors.add(value);
  return value;
}

// Home, the navigation count and the filter grid must see the same completed
// snapshot. Keep every page local to this read until the final cursor.
export async function savedTitlePages(owner: string, read: (path: string) => Promise<unknown>): Promise<Film[]> {
  const path = `/users/${encodeURIComponent(owner)}/watchlists`;
  const query = '?view=saved&includeDetails=true&includeRatings=true';
  const titles: Film[] = [];
  const seen = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | null = null;
  for (;;) {
    const raw = object(await read(path + query + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')));
    // Pre-paging servers ignore view=saved. The first compact API supports
    // cursors but omits rating counts, so it needs one legacy detail read.
    if (!cursor && raw.detailsIncluded === true)
      return completeList(object(await collectionPages(path + query, read, {fields: watchlistFields}, raw)), owner);
    if (raw.ownerId !== owner || !('nextCursor' in raw)) throw new Error(unavailable);
    const next = continuation(raw.nextCursor, cursors);
    const movies = raw.movieWatchlistWithWatchedStatus;
    const shows = raw.showWatchlistWithWatchedStatus;
    if (!Array.isArray(movies) || !Array.isArray(shows) || movies.length + shows.length > 400 ||
        (next !== null && !movies.length && !shows.length)) throw new Error(incomplete);
    if (!cursor && raw.ratingsIncluded === undefined)
      return completeList(object(await collectionPages(path + '?includeDetails=true', read, {fields: watchlistFields})), owner);
    if (raw.ratingsIncluded !== true) throw new Error(incomplete);
    for (const [rows, kind] of [[movies, 'movie'], [shows, 'show']] as const) {
      for (const item of rows) {
        const row = object(item);
        const title = object(row[kind]);
        if (row.removed === true || (row.userId != null && row.userId !== owner) ||
            row[kind + 'Id'] !== title.id || typeof row.watched !== 'boolean' ||
            typeof row.createdAt !== 'string' || !Array.isArray(title.genres) ||
            !('voteCount' in title && 'voteAverage' in title && 'tmdbVoteCount' in title && 'tmdbVoteAverage' in title))
          throw new Error(incomplete);
      }
    }
    for (const title of watchlist(raw)) {
      const key = mediaKey(title);
      if (seen.has(key)) throw new Error(incomplete);
      seen.add(key);
      titles.push(title);
    }
    if (next === null) return titles;
    cursor = next;
  }
}
