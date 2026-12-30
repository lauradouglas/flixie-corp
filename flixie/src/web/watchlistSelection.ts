import {text, type Film, type MediaKind} from './models';

export const watchlistSorts = [
  ['recent', 'Recently added'], ['runtimeAsc', 'Shortest first'],
  ['titleAsc', 'Title A–Z'], ['titleDesc', 'Title Z–A'],
  ['ratingDesc', 'Highest rated'], ['yearDesc', 'Newest first'], ['yearAsc', 'Oldest first'],
] as const;
export interface WatchlistFilters {
  opportunity?:''|'cinema'|'services';
  service?:string;
  providers?:number[];
  includeRentals?:boolean;
  people?:'watched'|'recommended'|'';
  sender?:string;
  availableDate?:string;
  query: string;
  media: 'all' | MediaKind;
  sort: typeof watchlistSorts[number][0];
  genre: string;
  year: string;
  minimumRating: string;
  maximumRuntime: string;
  release: '' | 'released' | 'upcoming' | 'unknown';
  watched: '' | 'watched' | 'unwatched';
}
export const defaultWatchlistFilters: WatchlistFilters = {
  query: '', media: 'all', sort: 'recent', genre: '', year: '', minimumRating: '', maximumRuntime: '', release: '', watched: '',
};
export function watchlistFilterCount(filters: WatchlistFilters) {
  return [filters.opportunity,filters.service,filters.people,filters.sender,filters.availableDate,filters.genre, filters.year, filters.minimumRating, filters.maximumRuntime, filters.release, filters.watched].filter(Boolean).length;
}
export function mergeWatchlistDetails(library: Film[], details: Film[]) {
  const byTitle = new Map(details.map(item => [`${item.kind}:${item.id}`, item]));
  return library.map(item => {
    const detail = byTitle.get(`${item.kind}:${item.id}`);
    return detail ? {...detail, raw: {...detail.raw, watchlistAddedAt: item.raw.watchlistAddedAt, watched: item.raw.watched}} : item;
  });
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}
export function watchlistOptions(items: Film[]) {
  const genres = new Set(items.flatMap(item => item.genres));
  if (items.some(item => item.genres.includes('Comedy') && item.genres.includes('Romance'))) genres.add('Rom com');
  return {
    genres: [...genres].sort((a, b) => a.localeCompare(b, 'en')),
    years: [...new Set(items.map(item => validDate(item.releaseDate)?.slice(0, 4)).filter((year): year is string => Boolean(year)))].sort().reverse(),
  };
}
function compareKnown(a: number | null, b: number | null, descending = false) {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return descending ? b - a : a - b;
}
export function selectWatchlist(items: Film[], filters: WatchlistFilters, now = new Date()) {
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  const query = filters.query.trim().toLocaleLowerCase('en');
  return items.map((item, index) => ({item, index})).filter(({item}) => {
    const date = validDate(item.releaseDate);
    if (filters.media !== 'all' && item.kind !== filters.media) return false;
    if (query && !item.title.toLocaleLowerCase('en').includes(query)) return false;
    if (filters.genre && !(filters.genre === 'Rom com'
      ? item.genres.includes('Comedy') && item.genres.includes('Romance') : item.genres.includes(filters.genre))) return false;
    if (filters.year && date?.slice(0, 4) !== filters.year) return false;
    if (filters.minimumRating && (item.score === null || item.score < Number(filters.minimumRating))) return false;
    if (filters.maximumRuntime && (item.runtime === null || item.runtime <= 0 || item.runtime > Number(filters.maximumRuntime))) return false;
    if (filters.release && (date ? date <= today ? 'released' : 'upcoming' : 'unknown') !== filters.release) return false;
    if (filters.watched && (item.raw.watched === true ? 'watched' : 'unwatched') !== filters.watched) return false;
    return true;
  }).sort((a, b) => {
    let result = 0;
    switch (filters.sort) {
      case 'recent': {
        const added = (item: Film) => { const date = Date.parse(text(item.raw.watchlistAddedAt)); return Number.isFinite(date) ? date : null; };
        result = compareKnown(added(a.item), added(b.item), true); break;
      }
      case 'titleAsc': result = a.item.title.localeCompare(b.item.title, 'en', {numeric:true}); break;
      case 'titleDesc': result = b.item.title.localeCompare(a.item.title, 'en', {numeric:true}); break;
      case 'runtimeAsc': result = compareKnown(a.item.runtime && a.item.runtime > 0 ? a.item.runtime : null, b.item.runtime && b.item.runtime > 0 ? b.item.runtime : null); break;
      case 'ratingDesc': result = compareKnown(a.item.score, b.item.score, true); break;
      case 'yearAsc': case 'yearDesc':
        result = compareKnown(validDate(a.item.releaseDate) ? Date.parse(a.item.releaseDate) : null, validDate(b.item.releaseDate) ? Date.parse(b.item.releaseDate) : null, filters.sort === 'yearDesc'); break;
    }
    return result || a.index - b.index;
  }).map(({item}) => item);
}
