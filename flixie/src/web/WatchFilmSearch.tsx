import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { CatalogueSearchForm, SearchPagination } from './CatalogueSearchControls';
import { useSession } from './auth';
import { Empty, ErrorState, Loading, Poster, Sheet } from './components';
import { useLoad } from './hooks';
import type { Film } from './models';

type SelectFilm = (film: Film) => void;

export default function WatchFilmSearch({ watchlist, onSelect, onClose }: {
  watchlist: Film[]; onSelect: SelectFilm; onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const title = query.trim();
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    if (title === term) return;
    const timer = window.setTimeout(() => setTerm(title), 300);
    return () => window.clearTimeout(timer);
  }, [title, term]);
  const suggestions = watchlist.filter(item => item.kind === 'movie').slice(0, 4);
  return <Sheet title="Log a watch" presentation="modal" className="fx-watch-picker" mobileFullScreen onClose={onClose}>
    <CatalogueSearchForm label="Search films" inputRef={input} value={query} onChange={setQuery} onSearch={setTerm} />
    <div className="fx-watch-content" key={title}>
      {!title ? suggestions.length
        ? <><h3>From your watchlist</h3><FilmChoices films={suggestions} onSelect={onSelect} /></>
        : <p className="fx-muted">Search for the film you watched to add it to your diary.</p>
        : title !== term ? <p className="fx-muted">Searching films…</p>
        : <FilmResults term={term} onSelect={onSelect} />}
    </div>
  </Sheet>;
}

function FilmResults({ term, onSelect }: { term: string; onSelect: SelectFilm }) {
  const { api } = useSession();
  const [page, setPage] = useState(1);
  const result = useLoad(`watch-film:${term}:${page}`, signal => api.searchCatalogue(term, 'movie', page, signal));
  if (result.loading) return <Loading layout="posterRows" label="Searching films…" />;
  if (result.error) return <ErrorState message={result.error} retry={result.retry} />;
  const films = result.data?.items.filter((item): item is Film => item.kind === 'movie') ?? [];
  return <>
    {films.length ? <>
      <p role="status" className="fx-visually-hidden">{films.length} {films.length === 1 ? 'film' : 'films'} on this page</p>
      <FilmChoices films={films} onSelect={onSelect} />
    </> : <div role="status"><Empty title="No films found">Try another title or check the spelling.</Empty></div>}
    {result.data && <SearchPagination page={page} totalPages={result.data.totalPages} onChange={setPage} />}
  </>;
}

function FilmChoices({ films, onSelect }: { films: Film[]; onSelect: SelectFilm }) {
  return <ul className="fx-watch-choices">
    {films.map(film => <li key={film.id}>
      <button type="button" onClick={() => onSelect(film)}>
        <span aria-hidden="true"><Poster film={film} /></span>
        <span><strong>{film.title}</strong>{film.releaseDate && <small>{film.releaseDate.slice(0, 4)}</small>}</span>
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </li>)}
  </ul>;
}
