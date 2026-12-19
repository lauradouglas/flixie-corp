import {diaryEntry, film, number, object, text, type DiaryEntry, type Film, type MediaKind} from './models';
import {diaryDateKey, diaryDateLabel} from './diaryDates';

export interface WatchedTitle {
  film: Film;
  date: string | null;
  rating: number | null;
  entries: DiaryEntry[];
}
export type WatchedSort = 'dateDesc' | 'dateAsc' | 'titleAsc' | 'titleDesc';
const score = (value: unknown) => {
  const result = number(value);
  return result !== null && result >= 1 && result <= 10 ? result : null;
};

/** Collection membership is authoritative; individual watches enrich those titles. */
export function watchedLibrary(movies: unknown, shows: unknown, watches: unknown, owner: string): WatchedTitle[] {
  if (![movies, shows, watches].every(Array.isArray)) throw new Error('Your watch history could not be loaded. Please try again.');
  const owned = (value: unknown) => {
    const row = object(value);
    if (text(row.userId) && row.userId !== owner) throw new Error('Your watch history could not be confirmed. Please reload it.');
    return row.removed !== true;
  };
  const history = new Map<number, DiaryEntry[]>();
  for (const value of watches as unknown[]) {
    if (!owned(value)) continue;
    const row = object(value);
    if (!text(row.id) || !object(row.movie).id) throw new Error('Your watch history could not be loaded.');
    const entry = diaryEntry(row);
    entry.rating = score(row.rating);
    const entries = history.get(entry.movie.id) ?? [];
    if (!entries.some(saved => saved.id === entry.id)) entries.push(entry);
    history.set(entry.movie.id, entries);
  }
  const result = new Map<string, WatchedTitle>();
  for (const [values, kind] of [[movies, 'movie'], [shows, 'show']] as [unknown[], MediaKind][]) {
    for (const value of values) {
      if (!owned(value)) continue;
      const row = object(value), title = film(row[kind], kind);
      if (!Number.isSafeInteger(title.id) || title.id <= 0 || title.title === 'Untitled') throw new Error('A watched title could not be loaded. Please try again.');
      const entries = kind === 'movie' ? [...(history.get(title.id) ?? [])].sort((a, b) => {
        const left = diaryDateKey(a.watchedAt), right = diaryDateKey(b.watchedAt);
        return left === null ? right === null ? 0 : 1 : right === null ? -1 : right.localeCompare(left);
      }) : [];
      const latest = entries[0];
      result.set(`${kind}:${title.id}`, {
        film: title,
        date: diaryDateKey(latest ? latest.watchedAt : text(kind === 'movie' ? row.watchedAt : row.createdAt)),
        rating: latest ? latest.rating : score(row.rating),
        entries,
      });
    }
  }
  return [...result.values()];
}

export function selectWatched(items: WatchedTitle[], query: string, kind: MediaKind, sort: WatchedSort) {
  const needle = query.trim().toLocaleLowerCase('en');
  return items.filter(item => item.film.kind === kind && item.film.title.toLocaleLowerCase('en').includes(needle)).sort((a, b) => {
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
