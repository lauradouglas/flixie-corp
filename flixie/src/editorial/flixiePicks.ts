import catalog from './flixie-picks.json';

export interface PickFilm {
  id: string;
  movieId?: number;
  showId?: number;
  mediaId?: number;
  mediaKind?: 'movie' | 'show';
  posterPath?: string;
  title: string;
  year: number | null;
  founderRating?: number | null;
  poster?: string;
  paragraphs: string[];
  cue: string;
  source: string;
  yearSource?: string;
  yearNote?: string;
}
export const interstellarGuide = 'what-to-watch-after-interstellar';
export const doomsdayGuide = 'what-to-watch-before-avengers-doomsday';
export const castGuide = 'avengers-doomsday-cast-non-superhero-movies';
export interface PickPoll {
  mode?: 'titles' | 'matches';
  question: string;
  options: { filmId:string; label:string }[];
}
export interface FlixiePick {
  releaseGuide?: import('./releaseSchedule').ReleaseGuide;
  subjectMovieId?: number | null;
  subjectMovieTitle?: string;
  subjectShowId?: number | null;
  subjectShowTitle?: string;
  poll?: PickPoll;
  challenge?: { id: string; joinDescription: string; rewardPipKey?: string | null; challengeEndsAt: string };
  slug: string;
  title: string;
  deck: string;
  titleAccent?: string;
  cueLabel?: string;
  mediaCount?: number;
  hasShows?: boolean;
  publishedAt?: string;
  updatedAt?: string;
  byline: string;
  readMinutes: number;
  spoilerFree: boolean;
  coverFilmIds: string[];
  intro: string[];
  films: PickFilm[];
  closingTitle: string;
  closing: string;
}

// Build-time published snapshot for SEO. Live readers revalidate against the public API.
export const flixiePicks: readonly FlixiePick[] = catalog.posts.map((post) => ({
  ...post,
  films: post.films.map((film) => ({
    ...film,
    mediaKind:
      'mediaKind' in film && film.mediaKind === 'show'
        ? ('show' as const)
        : ('movie' as const),
  })),
}));
export function pickSubject(post: FlixiePick) {
  if (post.subjectShowId)
    return { path: '/shows/' + post.subjectShowId, name: post.subjectShowTitle, type: 'TVSeries' };
  if (post.subjectMovieId)
    return { path: '/movies/' + post.subjectMovieId, name: post.subjectMovieTitle, type: 'Movie' };
}

export const picksPath = '/picks';
export const pickPath = (pick: FlixiePick) => `${picksPath}/${pick.slug}`;
export const pickMediaId = (film: PickFilm) =>
  film.mediaId ?? film.movieId ?? film.showId ?? 0;
export const pickMediaKind = (film: PickFilm) =>
  film.mediaKind ?? (film.showId ? 'show' : 'movie');
export const pickMediaPath = (film: PickFilm) =>
  `/${pickMediaKind(film) === 'show' ? 'shows' : 'movies'}/${pickMediaId(film)}`;
export const pickPosterPath = (film: PickFilm) =>
  film.poster && /^[a-z0-9-]+\.jpg$/.test(film.poster)
    ? `/picks/posters/${film.poster}`
    : film.posterPath?.startsWith('https://')
      ? film.posterPath
      : /^\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/.test(film.posterPath ?? '')
        ? `https://image.tmdb.org/t/p/w500${film.posterPath}`
        : '';
// Account editors use the shared media image resolver, which expects absolute
// URLs for site-owned artwork rather than TMDB-relative paths.
export const pickPosterUrl = (
  film: PickFilm,
  origin = 'https://www.flixie.co.uk'
) => {
  const path = pickPosterPath(film);
  return path ? new URL(path, origin).href : '';
};
export const pickForPath = (path: string) =>
  flixiePicks.find((pick) => pickPath(pick) === path.replace(/\/$/, ''));
export const isPicksPath = (path: string) =>
  path === picksPath || path === '/picks-reader' || /^\/picks\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path);
export function pickCoverFilms(pick: FlixiePick) {
  // Respect the editor's order, then fill missing or repeated cover slots.
  const byId = new Map(pick.films.map(film => [film.id, film]));
  const ids = new Set([...pick.coverFilmIds, ...byId.keys()]);
  return [...ids].filter(id => byId.has(id)).slice(0, 4).map(id => byId.get(id)!);
}
export const pickDocumentTitle = (pick: FlixiePick) => pick.slug === interstellarGuide
  ? 'What to Watch After Interstellar – 6 Films | Flixie Picks'
  : pick.slug === castGuide
    ? 'Avengers: Doomsday Cast in 6 Non-Superhero Films | Flixie Picks'
    : `${pick.title} | Flixie Picks`;
export const pickPages = Object.fromEntries(
  flixiePicks.map((pick) => [
    `pick-${pick.slug}`,
    {
      path: pickPath(pick),
      title: pickDocumentTitle(pick),
      description: pick.deck,
      label: pick.title,
    },
  ])
) as Record<
  `pick-${string}`,
  { path: string; title: string; description: string; label: string }
>;
export const isPickPage = (page: string) =>
  page === 'picks' || page === 'pickReader' || page.startsWith('pick-');
