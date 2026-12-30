import { useState, type ReactNode } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { FilmScores, ratedMovies } from './filmScores';

export function RatingPreferences({ revision, children }: { revision: number; children: ReactNode }) {
  const { api, user } = useSession();
  const key = 'flixie:rate-films-first:' + user?.id;
  const [preference, setPreference] = useState<{ key: string; enabled: boolean }>();
  const enabled = !!user && (preference?.key === key ? preference.enabled : read(key));
  const ratings = useLoad(key + ':' + revision + ':' + enabled, async (signal) => {
    if (!enabled) return null;
    api.assertIdentity(user.externalId);
    const raw = await api.request('/users/' + encodeURIComponent(user.id) + '/movies/ratings', { signal });
    api.assertIdentity(user.externalId);
    return ratedMovies(raw, user.id);
  });
  return (
    <FilmScores.Provider
      value={{
        enabled,
        failed: !!ratings.error,
        retry: ratings.retry,
        setEnabled(value) {
          window.localStorage.setItem(key, value ? 'yes' : 'no');
          setPreference({ key, enabled: value });
        },
        visible: (film) => !enabled || film?.kind !== 'movie' || ratings.data?.has(film.id) === true,
      }}
    >
      {children}
    </FilmScores.Provider>
  );
}
function read(key: string) {
  try {
    return window.localStorage.getItem(key) === 'yes';
  } catch {
    return false;
  }
}
