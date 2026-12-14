import type { Film } from "./models";

export const homeWatchlistPreviewLimit = 12;
function calendarDate(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value);
  if (!match) return null;
  const date = new Date(`${match[1]}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === match[1] ? match[1] : null;
}

/** Current saved membership wins over stale Watch soon/detail responses. */
export function homeWatchlistPreview(
  soon: readonly Film[] = [],
  library: readonly Film[] = [],
  now = new Date(),
) {
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  const marked = new Map<string, { position: number; film: Film }>();
  for (const item of soon) {
    const key = `${item.kind}:${item.id}`;
    if (item.kind === 'movie' && !marked.has(key)) marked.set(key, { position: marked.size, film: item });
  }
  const seen = new Set<string>();
  return library.flatMap((saved, index) => {
    const key = `${saved.kind}:${saved.id}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const selection = marked.get(key);
    const film = saved.releaseDate || !selection ? saved : { ...saved, releaseDate: selection.film.releaseDate };
    const date = calendarDate(film.releaseDate);
    return [{ film, watchSoon: !!selection, upcomingDate: date && date > today ? date : null, position: selection?.position, index }];
  }).sort((a, b) => {
    if (a.watchSoon !== b.watchSoon) return a.watchSoon ? -1 : 1;
    if (a.watchSoon) return a.position! - b.position!;
    if (!!a.upcomingDate !== !!b.upcomingDate) return a.upcomingDate ? -1 : 1;
    if (a.upcomingDate && b.upcomingDate) return a.upcomingDate.localeCompare(b.upcomingDate) || a.index - b.index;
    return a.index - b.index;
  }).slice(0, homeWatchlistPreviewLimit).map(({ film, watchSoon, upcomingDate }) => ({ film, watchSoon, upcomingDate }));
}

/** Preview actual saved films, with explicit Watch soon selections first. */
export function homeSavedFilms(
  soon: readonly Film[] = [],
  library: readonly Film[] = [],
) {
  const seen = new Set<number>();
  return [
    ...soon.map((film) => ({ film, watchSoon: true })),
    ...library.map((film) => ({ film, watchSoon: false })),
  ]
    .filter(({ film }) => {
      if (film.kind !== "movie" || seen.has(film.id)) return false;
      seen.add(film.id);
      return true;
    })
    .slice(0, 3);
}
