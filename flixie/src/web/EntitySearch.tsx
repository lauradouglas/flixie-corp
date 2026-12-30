import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { PageActions } from './pages';
import { ErrorState, FilmCard, Link, Poster } from './components';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { film, number, object, text, type JsonObject } from './models';

export function EntitySearch({
  query,
  scope,
  actions,
}: {
  query: string;
  scope: 'company' | 'collection';
  actions: PageActions;
}) {
  const { api, user } = useSession();
  const [page, setPage] = useState(1),
    [studio, choose] = useState<{ id: number; name: string; page: number }>();
  const path = studio
    ? '/search/company/' + studio.id + '/movies?page=' + page
    : '/search/' + scope + '?value=' + encodeURIComponent(query) + '&page=' + page;
  const result = useLoad(path, async (signal) => {
    if (!query) return null;
    const data = object(await api.request(path, { public: true, signal }));
    if (!Array.isArray(data.results)) throw Error('These results are unavailable. Try again.');
    const items = data.results.map(object).filter((i) => Number.isSafeInteger(i.id) && Number(i.id) > 0);
    return { items, pages: Math.min(500, number(data.totalPages) ?? number(data.total_pages) ?? 1) };
  });
  if (!query) return <p>Search by {scope === 'company' ? 'studio' : 'collection'} name.</p>;
  const render = (item: JsonObject) => {
    const id = number(item.id),
      name = text(item.name);
    if (studio) {
      const f = film(item);
      return (
        <FilmCard
          key={id}
          film={f}
          onSave={actions.save}
          saved={actions.saved(f)}
          busy={actions.busyIds.has('movie:' + id)}
        />
      );
    }
    if (scope === 'company')
      return (
        <button
          key={id}
          className="fx-profile-line fx-text-button"
          onClick={() => {
            choose({ id, name, page });
            setPage(1);
          }}
        >
          {name} <small>{text(item.originCountry)}</small>
        </button>
      );
    const to = '/app/collections?series=' + id;
    return (
      <Link
        key={id}
        className="fx-series-match"
        to={user ? to : '/app/sign-in?next=' + encodeURIComponent(to)}
      >
        {text(item.posterPath) && <Poster film={{ title: name, posterPath: text(item.posterPath) }} />}
        <strong>{name}</strong>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    );
  };
  return (
    <section className="fxt-page">
      {studio && (
        <>
          <button
            className="fx-text-button"
            onClick={() => {
              setPage(studio.page);
              choose(undefined);
            }}
          >
            Back to studios
          </button>
          <h2>{studio.name}</h2>
        </>
      )}
      {result.error ? (
        <ErrorState message={result.error} retry={result.retry} />
      ) : result.loading ? (
        <p role="status">Searching…</p>
      ) : result.data?.items.length ? (
        <div className={studio ? 'fxt-films' : 'fxt-stack'}>{result.data.items.map(render)}</div>
      ) : (
        <p>No matches. Try a different name.</p>
      )}
      {result.data?.pages > 1 && (
        <nav className="fx-search-pagination" aria-label="Search result pages">
          <button className="fx-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            {page} of {result.data.pages}
          </span>
          <button
            className="fx-button"
            disabled={page >= result.data.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
