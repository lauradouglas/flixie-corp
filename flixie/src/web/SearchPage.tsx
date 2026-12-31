import { EntitySearch } from './EntitySearch';
import { useState, useContext } from 'react';
import { usePhoneViewport } from './phoneViewport';
import { MemberCache } from './useMemberFeed';
import { PhoneMeta, PhoneSearch, SaveTitle } from './PhoneBrowse';
import { personPath, titlePath } from './routing';
import { BrowseRow, SharedCredits } from './DesktopBrowse';
import { useBrowseCountry } from './browseCountry';
import { discoverySnapshot } from './publicDiscovery';
import { featuredPerson, searchCredits, type CatalogueResult, type SearchScope } from './catalogueSearch';
import { ArrowRight, SlidersHorizontal, X } from 'lucide-react';
import { useSession } from './auth';
import { Empty, ErrorState, Link, Loading, Poster } from './components';
import { useLoad } from './hooks';
import { PersonImage } from './PersonPage';
import type { PageActions } from './pages';
import './catalogue-search.css';
import AdvancedSearchPage from './AdvancedSearchPage';

export default function SearchPage({
  query,
  actions,
  advanced = false,
}: {
  query: string;
  actions: PageActions;
  advanced?: boolean;
}) {
  return advanced ? <AdvancedSearchPage /> : <CatalogueSearch query={query} actions={actions} />;
}
function CatalogueSearch({ query, actions }: { query: string; actions: PageActions }) {
  const { api, user } = useSession();
  const phone = usePhoneViewport();
  const [scope, setScope] = useState<SearchScope | 'company' | 'collection'>(() => {
      const fromLink =
        typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('scope');
      return fromLink === 'company' ||
        fromLink === 'collection' ||
        fromLink === 'movie' ||
        fromLink === 'tv' ||
        fromLink === 'person'
        ? fromLink
        : 'all';
    }),
    [page, setPage] = useState(1);
  const [lastQuery, rememberQuery] = useState(query);
  if (query !== lastQuery) { rememberQuery(query); setPage(1); }
  const result = useLoad(`search:${query}:${scope}:${page}`, (signal) =>
    query.trim() && scope !== 'company' && scope !== 'collection'
      ? api.searchCatalogue(query.trim(), scope, page, signal)
      : Promise.resolve({ items: [], page: 1, totalPages: 1 }),
  );
  const items = result.data?.items ?? [];
  const featured = scope === 'all' && page === 1 ? featuredPerson(query, items) : undefined;
  const credits = useLoad('search-credits:' + featured?.id, async (signal) =>
    featured ? api.personCredits(featured.id, signal) : undefined,
  );
  const highlights = featured && credits.data ? searchCredits(featured, credits.data, items) : null;
  const labels = [
    ['all', 'All'],
    ['movie', 'Films'],
    ['tv', 'Shows'],
    ['person', 'People'],
    ['company', 'Studios'],
    ['collection', 'Collections'],
  ] as const;
  const cache = useContext(MemberCache)?.recentTitles;
  const [recents, showRecents] = useState(() => Array.from(cache?.values() ?? []).reverse());
  function remember(item: CatalogueResult) {
    if (!cache) return;
    const key = item.kind + ':' + item.id;
    cache.delete(key);
    cache.set(key, item);
    if (cache.size > 8) cache.delete(cache.keys().next().value!);
  }
  function forget(key?: string) {
    if (key) cache?.delete(key);
    else cache?.clear();
    showRecents(Array.from(cache?.values() ?? []).reverse());
  }
  function row(item: CatalogueResult, recent = false) {
    const key = item.kind + ':' + item.id,
      person = item.kind === 'person',
      name = person ? item.name : item.title;
    return (
      <article className={person ? 'fxp-row fx-search-person' : 'fxp-row'} key={key}>
        <Link
          className="fxp-title"
          to={person ? personPath(item.id) : titlePath(item.id, item.kind)}
          onNavigate={() => remember(item)}
        >
          {person ? (
            <div className="fx-search-person-photo">
              <PersonImage key={item.portrait} path={item.portrait} alt={name} />
            </div>
          ) : (
            <Poster film={item} />
          )}
          <div>
            <h3>{name}</h3>
            {person ? (
              <p>
                {item.department || 'Person'}
                {!recent && !(item === featured && highlights?.titles.length) && item.knownFor.length
                  ? ' · Known for ' + item.knownFor.join(', ')
                  : ''}
              </p>
            ) : recent && phone ? (
              <p>
                {[item.kind === 'show' ? 'TV show' : 'Film', item.releaseDate?.slice(0, 4)]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : (
              <>
                <PhoneMeta film={item} />
                {!recent && item.overview && <p className="fxp-synopsis">{item.overview}</p>}
              </>
            )}
          </div>
        </Link>
        {recent ? (
          <button
            className="fxp-icon"
            aria-label={'Remove ' + name + ' from recent searches'}
            onClick={() => forget(key)}
          >
            <X size={18} />
          </button>
        ) : (
          !person && <SaveTitle film={item} actions={actions} iconOnly />
        )}
      </article>
    );
  }
  const recent = recents
    .filter((item) => scope === 'all' || (item.kind === 'show' ? 'tv' : item.kind) === scope)
    .slice(0, 4);
  return (
    <section className={phone ? 'fxp fxp-search' : 'fxp fxd fxd-search'}>
      {phone ? (
        <h1 className="fx-sr-only">Search films, shows and people</h1>
      ) : (
        <div className="fxd-heading">
          <h1>
            Search<span className="fx-sr-only"> films, shows &amp; people</span>
          </h1>

        </div>
      )}
      <div className={phone ? undefined : 'fxd-duo'}>
        <div className="fx-search-column">
          <PhoneSearch key={query} query={query} scope={scope} />
          <div className="fx-search-tabs" role="group" aria-label="Search type">
            {labels.map(([key, label]) => (
              <button
                key={key}
                aria-pressed={scope === key}
                onClick={() => {
                  setScope(key);
                  setPage(1);
                }}
              >
                {label}
              </button>
            ))}
            {phone && !!query && <Link to="/app/search?advanced=1">Advanced</Link>}
          </div>
          {scope === 'company' || scope === 'collection' ? (
            <EntitySearch key={scope + query} query={query.trim()} scope={scope} actions={actions} />
          ) : query ? (
            result.loading ? (
              <Loading layout="posterRows" label="Searching…" />
            ) : result.error ? (
              <ErrorState message={result.error} retry={result.retry} />
            ) : items.length ? (
              <div className="fx-search-matches fx-search-results">
                {featured && row(featured)}
                {!!highlights?.titles.length && (
                  <section className="fx-search-credits">
                    <h2>{highlights.heading}</h2>
                    {highlights.titles.map((item) => row(item))}
                  </section>
                )}
                {items.filter((item) => item !== featured).map((item) => row(item))}
              </div>
            ) : (
              <Empty title={scope === 'person' ? 'No people found' : 'No results found'}>
                Try another title or name.
              </Empty>
            )
          ) : (
            <>
              {recent.length > 0 && (
                <section className="fxp-recent">
                  <div className="fxp-line">
                    <h2>Recent searches</h2>
                    <button onClick={() => forget()}>Clear all</button>
                  </div>
                  {recent.map((item) => row(item, true))}
                </section>
              )}
              {!phone && !recent.length && (
                <div className="fxd-empty">
                  <h2>Recent searches</h2>
                  <p>
                    {scope === 'all'
                      ? 'Films, shows and people you open from search will appear here.'
                      : 'No recent searches in this category.'}
                  </p>
                </div>
              )}
              {phone && (
                <Link className="fxp-prompt" to="/app/search?advanced=1">
                  <div>
                    <h2>Who worked together?</h2>
                    <p>Pick two people to see the films and shows they share.</p>
                    <strong>
                      Choose people <ArrowRight size={16} />
                    </strong>
                  </div>
                  <img src="/web/pip-hoodie.png" alt="" />
                </Link>
              )}
            </>
          )}
          {result.data && result.data.totalPages > 1 && (
            <nav className="fx-search-pagination" aria-label="Search result pages">
              <button className="fx-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span>
                {page} of {result.data.totalPages}
              </span>
              <button
                className="fx-button"
                disabled={page >= result.data.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </div>
        {!phone && (
          <aside className="fxd-aside">
            <SharedCredits />
            {!query && <PopularNow remember={remember} actions={actions} />}
          </aside>
        )}
      </div>
    </section>
  );
}

function PopularNow({
  actions,
  remember,
}: {
  actions: PageActions;
  remember: (item: CatalogueResult) => void;
}) {
  const { api } = useSession();
  const { country, ready } = useBrowseCountry();
  const movies = useLoad('popular:' + country + ready, async (signal) =>
    ready ? api.discovery('movie', signal, country) : undefined,
  );
  const shows = useLoad('popular-shows', async (signal) => api.discovery('show', signal));
  const films = movies.data ?? (country === discoverySnapshot.region ? discoverySnapshot.movies : []);
  const tv = shows.data ?? discoverySnapshot.shows;
  const picks = [films[0], tv[0], ...films.slice(1), ...tv.slice(1)].filter(Boolean).slice(0, 3);
  return (
    <section className="fxd-popular">
      <h2>Popular right now</h2>
      {picks.map((film) => (
        <BrowseRow key={film.kind + film.id} film={film} actions={actions} onOpen={() => remember(film)} />
      ))}
      {!picks.length && movies.loading && <Loading layout="posterRows" label="Loading popular titles…" />}
      {!picks.length && movies.error && (
        <ErrorState message="Popular titles couldn’t load." retry={movies.retry} />
      )}
    </section>
  );
}
