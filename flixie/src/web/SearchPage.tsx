import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { CatalogueSearchForm, SearchPagination } from './CatalogueSearchControls';
import { useSession } from './auth';
import { Empty, ErrorState, FilmCard, Link, Loading } from './components';
import { useLoad } from './hooks';
import { PersonImage } from './PersonPage';
import { navigate, personPath } from './routing';
import type { SearchScope } from './catalogueSearch';
import type { PageActions } from './pages';
import AdvancedSearchPage from './AdvancedSearchPage';

export default function SearchPage({ query, actions, advanced = false }: { query: string; actions: PageActions; advanced?: boolean }) {
  return advanced ? <AdvancedSearchPage /> : <CatalogueSearch query={query.trim()} actions={actions} />;
}
function CatalogueSearch({ query, actions }: { query: string; actions: PageActions }) {
  const [scope, setScope] = useState<SearchScope>('all');
  const labels = [['all', 'All'], ['movie', 'Films'], ['tv', 'Shows'], ['person', 'People']] as const;
  return <>
    <div className="fx-welcome fx-search-heading"><h1>Search films, shows &amp; people</h1></div>
    <SearchField key={query} query={query} scope={scope} />
    <div className="fx-search-filters" role="group" aria-label="Search type">
      {labels.map(([value, label]) => <button type="button" key={value} aria-pressed={scope === value}
        onClick={() => setScope(value)}>{label}</button>)}
    </div>
    {query ? <SearchResults key={`${scope}:${query}`} query={query} actions={actions} scope={scope} />
      : <div className="fx-search-helper">
          <div><h2>Who worked together?</h2><p>Find films and shows two people have in common.</p></div>
          <Link to="/app/search?advanced=1" className="fx-button">Try advanced search<ArrowRight size={18} aria-hidden="true" /></Link>
        </div>}
  </>;
}

function SearchField({ query, scope }: { query: string; scope: SearchScope }) {
  const [value, setValue] = useState(query);
  const label = { all: 'Search by title or name', movie: 'Search films', tv: 'Search shows', person: 'Search people' }[scope];
  return <CatalogueSearchForm label={label} value={value} onChange={setValue}
    onSearch={term => { if (term && term !== query) navigate('/app/search?q=' + encodeURIComponent(term)); }} />;
}

function SearchResults({ query, scope, actions }: { query: string; scope: SearchScope; actions: PageActions }) {
  const { api } = useSession();
  const [page, setPage] = useState(1);
  const result = useLoad(`search:${query}:${scope}:${page}`, signal => api.searchCatalogue(query, scope, page, signal));
  return <>
    <div className="fx-search-summary">
      <p className="fx-muted">Results for “{query}”</p>
      <Link to="/app/search?advanced=1" className="fx-text-button">Advanced search<ArrowRight size={18} aria-hidden="true" /></Link>
    </div>
    {result.loading ? <Loading layout="collection" label="Searching…" />
      : result.error ? <ErrorState message={result.error} retry={result.retry} />
      : result.data?.items.length ? <div className="fx-collection fx-search-results">
        {result.data.items.map(item => item.kind === 'person'
          ? <Link key={`person:${item.id}`} to={personPath(item.id)} className="fx-search-person">
              <div className="fx-search-person-photo"><PersonImage key={item.portrait} path={item.portrait} alt={item.name} /></div>
              <strong>{item.name}</strong><span>{item.department || 'Person'}</span>
              {item.knownFor.length > 0 && <small>Known for {item.knownFor.join(', ')}</small>}
            </Link>
          : <FilmCard key={`${item.kind}:${item.id}`} film={item} saved={actions.saved(item)} onSave={actions.save}
              busy={actions.busyIds.has(`${item.kind}:${item.id}`)} />)}
      </div> : <Empty title={scope === 'person' ? 'No people found' : scope === 'all' ? 'No results found' : 'No titles found'}>
        {scope === 'person' ? 'Try another name or check the spelling.' : 'Try another title or name, or check the spelling.'}
      </Empty>}
    {result.data && <SearchPagination page={page} totalPages={result.data.totalPages} onChange={setPage} />}
  </>;
}
