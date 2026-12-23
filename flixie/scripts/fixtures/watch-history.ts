// Fictional owner, viewing dates and scores. Used only by isolated checks/previews.
export function historyFixture(owner = 'fixture-casey') {
  const alien = {id: 348, title: 'Alien', posterPath: '/vfrQk5IPloGg1v9Rzbh2Eg3VGyM.jpg', releaseDate: '1979-05-25'};
  const interstellar = {id: 157336, title: 'Interstellar', posterPath: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', releaseDate: '2014-11-05'};
  const memento = {id: 77, title: 'Memento', posterPath: '', releaseDate: '2000-10-11'};
  const spider = {id: 569094, title: 'Spider-Man: Across the Spider-Verse', posterPath: '/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg', releaseDate: '2023-05-31'};
  const show = {id: 348, title: 'Alien: Earth', posterPath: '', firstAirDate: '2025-08-12'};
  const movies = [alien, interstellar, memento, spider].map((movie, index) => ({userId: owner, movieId: movie.id, watchedAt: index === 2 ? null : '2026-12-18T18:00:00Z', rating: index === 2 ? null : 9, movie}));
  const shows = [{userId: owner, showId: show.id, createdAt: '2026-12-12T18:00:00Z', show}];
  const watches = [
    {id: 'alien-latest', userId: owner, movieId: 348, movie: alien, watchedAt: '2026-12-18T18:00:00Z', watchedAtCinema: true, rating: 9, reviews: [{id: 'alien-review', userId: owner, watchEntryId: 'alien-latest', title: 'A second watch', body: 'Fictional spoiler review for testing disclosure.', containsSpoilers: true}]},
    {id: 'alien-first', userId: owner, movieId: 348, movie: alien, watchedAt: '2025-10-31T18:00:00Z', rating: 8.5},
    {id: 'interstellar-first', userId: owner, movieId: 157336, movie: interstellar, watchedAt: '2026-12-17T18:00:00Z', rating: 8},
    {id: 'memento-undated', userId: owner, movieId: 77, movie: memento, watchedAt: null, rating: null},
  ];
  const library = {detailsIncluded: true, movieWatchlistWithWatchedStatus: [{userId: owner, movieId: 348, movie: alien}, {userId: owner, movieId: 557, movie: {id: 557, title: 'Spider-Man', releaseDate: '2002-05-03'}}], showWatchlistWithWatchedStatus: []};
  const profile = {id: owner, username: 'fictional_casey', firstName: 'Casey', avatar: {}, profileBadges: ['OG_USER', 'FRAME:OG_USER'], relationship: 'self', detailsVisible: true, activityVisible: true, sharing: false, bio: 'Fictional local preview account.', stats: {films: movies.length, shows: shows.length, watchlist: 2, ratings: 3, reviews: 1}, favouriteMovies: [alien], favouriteShows: [show], favouritePeople: [], genres: []};
  return {movies, shows, watches, library, profile};
}

// Wire responses for the isolated website preview and integration checks.
export function historyResponse(data: ReturnType<typeof historyFixture>, url: URL, size = 40) {
  const detail = url.pathname.match(/\/movie\/(\d+)\/watches$/);
  if (detail) return data.watches.filter(watch => watch.movieId === Number(detail[1]));
  const params = url.searchParams;
  if (!url.pathname.match(/\/(movies|shows)\/watched$/) || params.get('page') !== 'true') {
    throw new Error('Unexpected watch history read');
  }
  const shows = url.pathname.endsWith('/shows/watched');
  const rows = shows ? data.shows : data.movies.map((row, index) => ({
    ...row, watchCount: [2, 1, 1, 0][index], reviewed: index === 0,
  }));
  const term = params.get('q')?.toLowerCase() ?? '';
  const title = (row: typeof rows[number]) => 'movie' in row ? row.movie.title : row.show.title;
  const matches = rows.filter(row => title(row).toLowerCase().includes(term));
  const sort = params.get('sort');
  if (sort?.startsWith('title')) matches.sort((a,b) => title(a).localeCompare(title(b)));
  if (sort === 'titleDesc' || sort === 'dateAsc') matches.reverse();
  const offset = Number(params.get('cursor'));
  return {total: rows.length, items: matches.slice(offset, offset + size),
    nextCursor: offset + size < matches.length ? String(offset + size) : null};
}
