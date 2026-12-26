import {useContext, useEffect, useRef, useState} from 'react';
import {ArrowRight, ChevronRight, Search} from 'lucide-react';
import {websiteAnalytics} from '../websiteAnalytics';
import {SessionContext, type Session} from './auth';
import {Link, Poster} from './components';
import {useLoad} from './hooks';
import {mediaKey} from './models';
import {discoveryYear} from './publicDiscovery';
import {navigate, titlePath} from './routing';

const searchPath = (term: string) => '/app/search?q=' + encodeURIComponent(term);

function Matches({term, api}: {term: string; api: Session['api']}) {
  const result = useLoad(term, signal => api.searchCatalogue(term, 'all', 1, signal));
  const titles = result.data?.items.filter(item => item.kind !== 'person').slice(0, 3);
  return <div className="fx-home-matches">
    {result.loading ? <p role="status">Searching…</p> : result.error ?
      <button type="button" className="fx-text-button" onClick={result.retry}>Search failed. Try again</button> :
      titles?.length ? titles.map(item => <Link key={mediaKey(item)} to={titlePath(item.id, item.kind)}>
        <Poster film={item}/>
        <span>{item.title}<small>{[discoveryYear(item.releaseDate), item.kind === 'movie' ? 'Film' : 'TV'].filter(Boolean).join(' · ')}</small></span>
        <ChevronRight size={18} aria-hidden="true"/>
      </Link>) : <p role="status">No matching titles. Try another name.</p>}
    <Link to={searchPath(term)} className="fx-text-button">See all results <ArrowRight size={16} aria-hidden="true"/></Link>
  </div>;
}

export default function MobileHomeSearch() {
  return <div className="fx-home-mobile">
    <div role="heading" aria-level={1}>Find where to watch <span>films and TV shows.</span></div>
    <p>See what’s on your services and save films for another night.</p>
    <MobileTitleSearch home/>
  </div>;
}

export function MobileTitleSearch({home = false}: {home?: boolean}) {
  // Before account restoration the public shell still supports a normal GET.
  const session = useContext(SessionContext);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState('');
  const term = query.trim();
  const counted = useRef(false);
  function markSearch() {
    if (!home || counted.current) return;
    counted.current = true;
    websiteAnalytics().capture('website_home_search_used');
  }
  useEffect(() => {
    if (!term) counted.current = false;
    if (term.length < 2) {
      setPreview('');
      return;
    }
    const timer = setTimeout(() => {
      markSearch();
      setPreview(term);
    }, 300);
    return () => clearTimeout(timer);
  }, [term, home]);
  return <>
    <form role="search" action="/app/search" method="get" onSubmit={event => {
      if (term) markSearch();
      if (!session) return;
      event.preventDefault();
      if (term) navigate(searchPath(term));
      else event.currentTarget.querySelector('input')?.focus();
    }}>
      <Search size={19} aria-hidden="true"/>
      <input name="q" type="search" aria-label="Search films and TV shows" placeholder="Search films & TV"
        autoComplete="off" value={query} onChange={event => setQuery(event.target.value)}/>
      <button type="submit" aria-label="Search"><ArrowRight size={20} aria-hidden="true"/></button>
    </form>
    {session && term && term === preview && <Matches term={term} api={session.api}/>}
  </>;
}
