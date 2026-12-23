import {diaryEntry, film, number, object, text, type DiaryEntry, type Film, type MediaKind} from './models';
import {diaryDateKey, diaryDateLabel} from './diaryDates';

export interface WatchedTitle {
  film: Film;
  date: string | null;
  rating: number | null;
  watchCount: number | null;
  reviewed: boolean;
}
export type WatchedSort = 'dateDesc' | 'dateAsc' | 'titleAsc' | 'titleDesc';
export type WatchedFilters = {kind: MediaKind; query: string; sort: WatchedSort};
export type WatchedPage = {items: WatchedTitle[]; nextCursor: string | null; total: number; paged: boolean};

const score = (value: unknown) => {
  const result = number(value);
  return result !== null && result >= 1 && result <= 10 ? result : null;
};

function owned(value: unknown, owner: string) {
  const row = object(value);
  if (row.userId !== owner) throw new Error('Your watch history could not be confirmed. Please reload it.');
  return row;
}

export function watchedPage(value: unknown, owner: string, kind: MediaKind, cursor?: string): WatchedPage {
  // Older servers can ignore page=true and send the complete selected collection.
  const page = object(value), paged = !Array.isArray(value);
  const rows = paged ? page.items : value;
  const next = paged ? page.nextCursor : null;
  const total = number(page.total);
  if (!Array.isArray(rows) || (paged && (total === null || !Number.isSafeInteger(total) || total < 0)) ||
      (next !== null && (typeof next !== 'string' || !next || next === cursor)) || (cursor && !paged)) {
    throw new Error('Your watch history could not be loaded. Please try again.');
  }
  const items = new Map<number, WatchedTitle>();
  for (const value of rows) {
    const row = owned(value, owner);
    if (row.removed === true) continue;
    const title = film(row[kind], kind);
    const id = row[kind === 'movie' ? 'movieId' : 'showId'];
    if (title.title === 'Untitled' || (id !== undefined && number(id) !== title.id)) {
      throw new Error('A watched title could not be loaded. Please try again.');
    }
    if (items.has(title.id)) continue;
    const count = number(row.watchCount);
    items.set(title.id, {
      film: title,
      date: diaryDateKey(text(kind === 'movie' ? row.watchedAt : row.createdAt)),
      rating: score(row.rating),
      watchCount: kind === 'movie' && count !== null && Number.isSafeInteger(count) && count >= 0 ? count : null,
      reviewed: row.reviewed === true,
    });
  }
  return {items: [...items.values()], total: paged ? total! : items.size, nextCursor: typeof next === 'string' ? next : null, paged};
}

export function appendWatched(current: WatchedPage, next: WatchedPage): WatchedPage {
  const seen = new Set(current.items.map(item => item.film.id));
  return {...next, items: [...current.items, ...next.items.filter(item => !seen.has(item.film.id))]};
}

export function filmHistory(value: unknown, owner: string, movieId: number): DiaryEntry[] {
  if (!Array.isArray(value)) throw new Error('Your viewings could not be loaded. Please try again.');
  const entries = new Map<string, DiaryEntry>();
  for (const raw of value) {
    const row = owned(raw, owner);
    if (row.removed === true) continue;
    if (!text(row.id) || number(row.movieId) !== movieId || number(object(row.movie).id) !== movieId) {
      throw new Error('Your viewings could not be confirmed. Please reload this film.');
    }
    if (!entries.has(text(row.id))) {
      const entry = diaryEntry(row);
      entries.set(entry.id, {...entry, rating: score(row.rating)});
    }
  }
  return [...entries.values()].sort((a, b) =>
    (diaryDateKey(b.watchedAt) ?? '').localeCompare(diaryDateKey(a.watchedAt) ?? ''));
}

// Paged responses are already searched and ordered across the entire library.
export function selectWatched(page: WatchedPage, {query, sort}: WatchedFilters) {
  if (page.paged) {
    if (sort.startsWith('title')) return page.items;
    // Unknown dates can fall before real dates on ascending server pages.
    return [...page.items.filter(item => item.date), ...page.items.filter(item => !item.date)];
  }
  const needle = query.trim().toLocaleLowerCase('en');
  return page.items.filter(item => item.film.title.toLocaleLowerCase('en').includes(needle)).sort((a, b) => {
    if (sort === 'titleAsc' || sort === 'titleDesc') return a.film.title.localeCompare(b.film.title, 'en', {numeric: true}) * (sort === 'titleDesc' ? -1 : 1);
    if (a.date === null) return b.date === null ? 0 : 1;
    if (b.date === null) return -1;
    return a.date.localeCompare(b.date) * (sort === 'dateDesc' ? -1 : 1);
  });
}

export function watchedDate(item: Pick<WatchedTitle, 'film' | 'date'>) {
  if (item.film.kind === 'show') return item.date ? `Added to watched ${diaryDateLabel(item.date, {day: 'numeric', month: 'short', year: 'numeric'})}` : 'Added date unknown';
  return item.date ? diaryDateLabel(item.date, {day: 'numeric', month: 'short', year: 'numeric'}) : 'Date unsure';
}
