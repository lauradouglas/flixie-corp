// Local preview and tests only. Never write a draft to the publication cache.
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
export function interstellarFixture() {
  const { slug, content } = read('../../docs/editorial-drafts/interstellar/article.json');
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
  return { ...content, slug, films, mediaCount: films.length, readMinutes: 4, publishedAt: date, updatedAt: date };
}
