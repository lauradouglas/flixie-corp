import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useSession } from './auth';
import { Empty, ErrorState, FilmCard, Link, Loading } from './components';
import { useLoad } from './hooks';
import { PersonImage } from './PersonPage';
import { personPath } from './routing';
import type { SearchScope } from './catalogueSearch';
import type { PageActions } from './pages';
import './catalogue-search.css';
import AdvancedSearchPage from './AdvancedSearchPage';

export default function SearchPage({ query, actions, advanced = false }: { query: string; actions: PageActions; advanced?: boolean }) {
  return advanced ? <AdvancedSearchPage /> : <CatalogueSearch query={query} actions={actions} />;
}
function CatalogueSearch({ query, actions }: { query: string; actions: PageActions }) {
  const { api } = useSession();
  const [scope, setScope] = useState<SearchScope>('all'), [page, setPage] = useState(1);
  const result = useLoad(`search:${query}:${scope}:${page}`, signal => query.trim()
    ? api.searchCatalogue(query.trim(), scope, page, signal)
    : Promise.resolve({ items: [], page: 1, totalPages: 1 }));
  const labels = [['all', 'All'], ['movie', 'Films'], ['tv', 'Shows'], ['person', 'People']] as const;
  return <>
    <div className="fx-welcome fx-search-heading"><div><h1>Search films, shows &amp; people</h1>
      <p>{query ? `Results for “${query}”` : 'Find a film, show, actor or filmmaker.'}</p>
    </div><Link to="/app/search?advanced=1" className="fx-button">Advanced search<ArrowRight size={18} aria-hidden="true" /></Link></div>
    <div className="fx-search-filters" role="group" aria-label="Search type">
      {labels.map(([value, label]) => <button type="button" key={value} aria-pressed={scope === value}
        onClick={() => { setScope(value); setPage(1); }}>{label}</button>)}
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
      </div> : query ? <Empty title={scope === 'person' ? 'No people found' : scope === 'all' ? 'No results found' : 'No titles found'}>
        {scope === 'person' ? 'Try another name or check the spelling.' : 'Try another title or name, or check the spelling.'}
      </Empty> : <div className="fx-search-helper"><div><h2>Who worked together?</h2><p>Find films and shows two people have in common.</p></div><Link to="/app/search?advanced=1" className="fx-button">Try advanced search<ArrowRight size={18} aria-hidden="true" /></Link></div>}
    {result.data && result.data.totalPages > 1 && <nav className="fx-search-pagination" aria-label="Search result pages">
      <button type="button" className="fx-button" disabled={page <= 1} onClick={() => setPage(n => n - 1)}><ArrowLeft size={17} aria-hidden="true" />Previous</button>
      <span>Page {page} of {result.data.totalPages}</span>
      <button type="button" className="fx-button" disabled={page >= result.data.totalPages} onClick={() => setPage(n => n + 1)}>Next<ArrowRight size={17} aria-hidden="true" /></button>
    </nav>}
  </>;
}
