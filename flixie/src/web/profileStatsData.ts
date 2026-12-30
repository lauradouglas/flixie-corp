import { film, list, number, object, text, type Account } from './models';
import type { FlixieApi } from './api';
import { diaryDateKey } from './diaryDates';

const count = (n: unknown) => Math.max(0, number(n) ?? 0);
const groups = (rows: unknown) =>
  list(rows)
    .map(object)
    .map((r) => ({
      name: text(r.name),
      count: count(r.watchCount ?? r.count),
      id: number(r.id),
      average: number(r.average),
    }))
    .filter((r) => r.name);
const titles = (raw: unknown) =>
  list(raw)
    .map(object)
    .map((r) => ({
      film: film({ ...r, id: r.movieId ?? r.id }),
      rating: number(r.rating),
      watches: count(r.watchCount),
    }));
export function annualStats(raw: unknown, year: number) {
  const row = object(raw),
    i = object(row.insights);
  if (row.year !== year || !Array.isArray(row.monthlyWatchCounts) || number(row.totalWatchCount) === null)
    throw Error('Couldn’t confirm the selected year.');
  const months = Array<number>(12).fill(0);
  for (const m of row.monthlyWatchCounts.map(object)) {
    const index = count(m.month) - 1;
    if (index >= 0 && index < 12) months[index] = count(m.watchCount);
  }
  return {
    year,
    months,
    unique: count(row.totalMoviesWatched),
    watches: count(row.totalWatchCount),
    minutes: Math.round(count(row.totalEstimatedWatchHours) * 60),
    genres: groups(row.topGenres),
    directors: groups(row.topDirectors),
    top: titles(row.highestRatedMovies),
    repeats: titles(row.mostRewatchedMovies),
    insights: row.insights
      ? {
          first: count(i.firstWatches),
          rewatches: count(i.rewatches),
          episodes: count(i.episodes),
          shows: count(i.shows),
          monthFilms: count(i.monthMovies),
          monthEpisodes: count(i.monthEpisodes),
          plans: count(i.confirmedPlans),
          decades: groups(i.decades),
          languages: groups(i.languages),
          rated: groups(i.highestRatedGenres),
          distribution: Array.from({ length: 10 }, (_, k) => count(list(i.distribution)[k])),
        }
      : null,
  };
}

export type AnnualStats = ReturnType<typeof annualStats>;
export function ownerMilestones(raw: unknown) {
  const payload = object(raw);
  if (payload.visibility !== 'owner' || !Array.isArray(payload.items))
    throw Error('Couldn’t load your milestones.');
  const items = payload.items.map(object).map((r) => ({
    id: text(r.id),
    family: text(r.family),
    group: text(r.group),
    title: text(r.title),
    description: text(r.description),
    target: count(r.target),
    progress: count(r.progress),
    earned: r.earned === true,
    earnedAt: diaryDateKey(text(r.earnedAt)),
  }));
  const families = new Set<string>();
  const next = items.filter((r) => {
    if (r.earned || families.has(r.family)) return false;
    families.add(r.family);
    return true;
  });
  const earned = items
    .filter((r) => r.earned)
    .sort((a, b) => (b.earnedAt || '').localeCompare(a.earnedAt || '') || b.target - a.target);
  return { items, earned, next, pending: payload.collectionsPending === true };
}
export function lifetimeStats(watched: unknown, rated: unknown, owner: string) {
  function owned(input: unknown) {
    if (!Array.isArray(input)) throw Error('Couldn’t load your film history.');
    return input.map(object).filter((r) => {
      if (r.userId && r.userId !== owner) throw Error('Couldn’t confirm your film history.');
      return !r.removed;
    });
  }
  const movies = owned(watched).map((r) => ({ film: film(r.movie), date: diaryDateKey(text(r.watchedAt)) }));
  const ratings = owned(rated)
    .map((r) => ({ film: film(r.movie), rating: count(r.rating), date: text(r.createdAt) }))
    .filter((r) => r.rating >= 1 && r.rating <= 10)
    .sort((a, b) => b.date.localeCompare(a.date));
  const byYear = new Map<number, number>();
  let minutes = 0;
  for (const row of movies) {
    minutes += row.film.runtime || 0;
    if (!row.date) continue;
    const year = Number(row.date.slice(0, 4));
    byYear.set(year, (byYear.get(year) || 0) + 1);
  }
  const years = [...byYear].sort(([a], [b]) => b - a);
  return {
    movies,
    years,
    minutes,
    ratings,
    average: ratings.length ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length : null,
  };
}

export function statsFor(api: FlixieApi, account: Account, signal: AbortSignal) {
  const get = (path: string) => {
    api.assertIdentity(account.externalId);
    return api.request(`/users/${encodeURIComponent(account.id)}/${path}`, { signal });
  };
  return {
    annual: async (year: number) => annualStats(await get('movie/wrapped/' + year), year),
    milestones: async () => ownerMilestones(await get('milestones')),
    lifetime: async () => {
      const [watched, ratings] = await Promise.all([get('movies/watched'), get('movies/ratings')]);
      return lifetimeStats(watched, ratings, account.id);
    },
  };
}
export function tasteLabel(genres: string[]) {
  const labels = [
    ['horror', 'Darkness Devotee'],
    ['science fiction', 'Galaxy Brain'],
    ['sci-fi', 'Galaxy Brain'],
    ['animation', 'Forever Young'],
    ['romance', 'Hopeless Romantic'],
    ['comedy', 'The Laugh Seeker'],
    ['thriller', 'Edge-of-Seat Expert'],
    ['crime', 'Detective at Heart'],
    ['mystery', 'Amateur Sleuth'],
    ['action', 'Adrenaline Junkie'],
    ['adventure', 'The Explorer'],
    ['fantasy', 'World Builder'],
    ['documentary', 'Truth Seeker'],
    ['history', 'Time Traveller'],
    ['music', 'Soundtrack Lover'],
    ['western', 'Wild West Wanderer'],
    ['family', 'Big Kid at Heart'],
    ['war', 'History Buff'],
    ['drama', 'Emotional Deep Diver'],
  ];
  return labels.find(([pattern]) => genres.some((g) => g.toLowerCase().includes(pattern)))?.[1];
}
