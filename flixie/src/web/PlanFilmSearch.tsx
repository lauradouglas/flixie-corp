import { useState } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { Poster, ErrorState } from './components';
import type { Film } from './models';
export function PlanFilmSearch({ films, add }: { films: Film[]; add: (f: Film) => void }) {
  const { api } = useSession();
  const [query, setQuery] = useState(''),
    [search, setSearch] = useState('');
  const result = useLoad('film:' + search, (signal) =>
    search ? api.search(search, signal) : Promise.resolve([])
  );
  const options = result.data
    ?.filter((f) => f.kind === 'movie' && !films.some((other) => other.id === f.id))
    .slice(0, 8);
  return (
    <div className="fx-plan-controls">
      <label className="fx-plan-input">
        Find a film
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setSearch(query.trim());
            }
          }}
        />
      </label>
      <button type="button" className="fx-button" disabled={!query.trim()} onClick={() => setSearch(query.trim())}>
        Search films
      </button>
      {result.loading && search && <span role="status">Looking for films…</span>}
      {result.error && <ErrorState message={result.error} retry={result.retry} />}
      {search && options?.length === 0 && <p>No other films found. Try another title.</p>}
      {options?.map((f) => (
        <button
          key={f.id}
          type="button"
          className="fx-button fx-film-choice"
          onClick={() => {
            setSearch('');
            setQuery('');
            add(f);
          }}
        >
          <Poster film={f} />
          {f.title}
          {f.releaseDate ? ' · ' + f.releaseDate.slice(0, 4) : ''}
        </button>
      ))}
    </div>
  );
}
