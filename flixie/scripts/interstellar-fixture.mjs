// Local preview and tests only. Never write a draft to the publication cache.
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
export const interstellarFixture = () => articleFixture('interstellar');
export const castFixture = () => articleFixture('avengers-doomsday');
export const watchOrderPoll = () => read('../../docs/editorial-drafts/avengers-doomsday/watch-order-poll.json');
function articleFixture(directory) {
  const { slug, content } = read('../../docs/editorial-drafts/' + directory + '/article.json');
  const { titles } = read('../src/catalog/titles.json');
  const films = content.films.map((film) => {
    const movie = titles.find((row) => row.kind === 'movie' && row.id === film.mediaId);
    if (!movie) throw Error('Missing local film ' + film.id);
    return {
      ...film,
      title: movie.title,
      posterPath: movie.posterPath,
      movieId: movie.id,
      year: Number(movie.releaseDate.slice(0, 4)),
    };
  });
  const date = '2026-12-26T22:00:00.000Z';
  const subjectMovieTitle = titles.find((row) => row.kind === 'movie' && row.id === content.subjectMovieId)?.title;
  return { ...content, slug, subjectMovieTitle, films, mediaCount: films.length, readMinutes: directory === 'interstellar' ? 4 : 3, publishedAt: date, updatedAt: date };
}
