import { createContext, useContext } from 'react';
import { object, type Film } from './models';

export function ratedMovies(raw: unknown, owner: string) {
  if (!Array.isArray(raw)) throw Error('Could not check your film ratings.');
  const ids = new Set<number>();
  for (const value of raw) {
    const row = object(value);
    if (row.userId && row.userId !== owner) throw Error('Could not confirm these ratings.');
    const id = Number(row.movieId ?? object(row.movie).id),
      score = Number(row.rating);
    if (row.removed !== true && Number.isSafeInteger(id) && id > 0 && score >= 1 && score <= 10) ids.add(id);
  }
  return ids;
}
export const FilmScores = createContext({
  enabled: false,
  setEnabled: (_enabled: boolean) => {},
  failed: false,
  retry: () => {},
  visible: (_film: Pick<Film, 'kind' | 'id'>): boolean => true,
});
export const useFilmScores = () => useContext(FilmScores);
