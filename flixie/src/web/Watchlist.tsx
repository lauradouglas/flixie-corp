import {useEffect, useId, useMemo, useState, type ChangeEvent} from 'react';
import {ShowMore} from './ShowMore';
import {Search, Shuffle, SlidersHorizontal, X} from 'lucide-react';
import {useSession} from './auth';
import {Empty, ErrorState, FilmCard, Loading} from './components';
import {useWatchlistItems, type WatchlistLibrary} from './useWatchlistLibrary';
import type {PageActions} from './pages';
import {defaultWatchlistFilters, selectWatchlist, watchlistFilterCount, watchlistOptions, watchlistSorts, type WatchlistFilters} from './watchlistSelection';
import {MatchReason, useWatchlistMood} from './WatchlistMood';
import {mediaKey} from './models';
import './watchlist.css';
import {useMobileTask} from './useMobileTask';
import EmptyWatchlist from './EmptyWatchlist';
import WatchedPage from './Watched';
import {navigate} from './routing';
import {useWatchlistPosition} from './watchlistPosition';

interface Props {
  library: WatchlistLibrary;
  actions: PageActions;
  revision?: number;
  historyRevision?: number;
  showWatched?: boolean;
}
export default function WatchlistPage(props: Props) {
  const {user} = useSession();
  return <WatchlistContent key={`${user?.externalId ?? 'guest'}:${user?.id ?? ''}`} {...props}/>;
}
function WatchlistContent(props: Props) {
  const [watched, setWatched] = useState(props.showWatched ?? new URLSearchParams(window.location.search).get('view') === 'watched');
  // A direct Watched link does not need the saved grid or its filter data.
  // Once visited, keep each tab mounted to preserve its filters and position.
  const [savedMounted, setSavedMounted] = useState(!watched);
  const [historyMounted, setHistoryMounted] = useState(watched);
  // Keep the user's filters mounted, but defer any invalidation until they return.
  const historyRevision = props.historyRevision ?? props.revision ?? 0;
  const [lastVisible, setLastVisible] = useState(historyRevision);
  useEffect(() => {
    if (watched) {
      setHistoryMounted(true);
      setLastVisible(historyRevision);
    } else setSavedMounted(true);
  }, [watched, historyRevision]);
  useEffect(() => {if (props.showWatched !== undefined) setWatched(props.showWatched);}, [props.showWatched]);
  function changeView(value: boolean) {
    setWatched(value);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('view', 'watched'); else url.searchParams.delete('view');
    navigate(url.pathname + url.search, true);
  }
  const mobile = useMobileTask();
  const starter = mobile && !watched && !props.library.loading && !props.library.error && props.library.data?.length === 0;
  const picker = <button type="button" className={starter ? 'fx-text-button' : 'fx-button fx-primary'} onClick={() => props.actions.open({type:'picker'})}>
    <Shuffle size={17} aria-hidden="true"/>Pick for us tonight
  </button>;
  return <section aria-label="Your library">
    <h1 className="fx-sr-only">{watched ? 'Watched' : 'Watchlist'}</h1>
    <div className="fx-library-heading">
      <div className="fx-library-switch" role="group" aria-label="Library view"><button type="button" aria-pressed={!watched} onClick={() => changeView(false)}>Watchlist</button><button type="button" aria-pressed={watched} onClick={() => changeView(true)}>Watched</button></div>
      {!watched && !starter && picker}
    </div>
    {(savedMounted || !watched) && <div className="fx-library-view" hidden={watched}><SavedWatchlist {...props} starter={starter}/>
      {starter && picker}</div>}
    {(historyMounted || watched) && <div className="fx-library-view" hidden={!watched}><WatchedPage actions={props.actions} revision={watched ? historyRevision : lastVisible}/></div>}
  </section>;
}
function SavedWatchlist({library, actions, revision = 0, starter}: Props & {starter:boolean}) {
  const {user} = useSession();
  const filterId = useId();
  const details = useWatchlistItems(library, user, revision);
  const {items, ready} = details;
  const {filters, setFilters, expanded, setExpanded, results, openTitle, limit, showMore} =
    useWatchlistPosition(library.loading || details.loading || !!library.error);
  const selected = useMemo(() => selectWatchlist(items, filters), [items, filters]);
  const options = useMemo(() => watchlistOptions(items), [items]);
  const count = watchlistFilterCount(filters);
  const mood = useWatchlistMood(selected, filters, revision, library.loading || !!library.error || (count > 0 && details.loading));
  const visible = mood.ordered ?? selected;
  const page = mood.matches ? mood : {limit, showMore};
  const hasFilters = count > 0 || Boolean(filters.query) || filters.media !== 'all' || filters.sort !== 'recent';
  function change<K extends keyof WatchlistFilters>(key: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFilters({...filters, [key]: event.target.value});
  }
  function clear() { setFilters({...defaultWatchlistFilters}); }
  return <section className="fx-watchlist-page" aria-label="Watchlist">
    {library.loading ? <Loading layout="collection" label="Loading your watchlist…"/> : library.error ? <ErrorState message={library.error} retry={library.retry}/> : items.length ? <>
      <div className="fx-watchlist-toolbar">
        <label className="fx-watchlist-search">Search your watchlist
          <span><Search size={18} aria-hidden="true"/><input type="search" value={filters.query} onChange={change('query')} placeholder="Search saved titles" aria-controls="watchlist-results"/></span>
        </label>
        <label>Type<select value={filters.media} onChange={change('media')}><option value="all">Films &amp; TV</option><option value="movie">Films</option><option value="show">TV shows</option></select></label>
        <label>Sort by<select value={filters.sort} onChange={change('sort')}>{watchlistSorts.map(([value, label]) => <option key={value} value={value} disabled={!ready && !['recent','titleAsc','titleDesc'].includes(value)}>{label}</option>)}</select></label>
        <button type="button" className="fx-button fx-watchlist-filter-toggle" aria-expanded={expanded} aria-controls={filterId} onClick={() => setExpanded(value => !value)}><SlidersHorizontal size={18} aria-hidden="true"/>Filters{count > 0 ? ` (${count})` : ''}</button>
        {user && mood.toggle}
      </div>
      <div id={filterId} className="fx-watchlist-filter-panel" hidden={!expanded}>
        {!ready && <p className="fx-small fx-muted" role="status">{details.error ? 'Search, type and title sorting are available. Other filters need title details.' : 'Loading details for your filters…'}</p>}
        <fieldset disabled={!ready}>
          <legend className="fx-sr-only">Watchlist filters</legend>
          <label>Genre<select value={filters.genre} onChange={change('genre')}><option value="">All genres</option>{options.genres.map(genre => <option key={genre}>{genre}</option>)}</select></label>
          <label>Release year<select value={filters.year} onChange={change('year')}><option value="">All years</option>{options.years.map(year => <option key={year}>{year}</option>)}</select></label>
          <label>Minimum rating<select value={filters.minimumRating} onChange={change('minimumRating')}><option value="">Any rating</option>{[5,6,7,8].map(score => <option key={score} value={score}>{score}+ /10</option>)}</select></label>
          <label>Maximum length<select value={filters.maximumRuntime} onChange={change('maximumRuntime')}><option value="">Any length</option>{[30,60,90,120,150].map(minutes => <option key={minutes} value={minutes}>Up to {minutes} min</option>)}</select></label>
          <label>Release<select value={filters.release} onChange={change('release')}><option value="">Any release</option><option value="released">Released</option><option value="upcoming">Coming soon</option><option value="unknown">Date unknown</option></select></label>
          <label>Watch status<select value={filters.watched} onChange={change('watched')}><option value="">All saved titles</option><option value="unwatched">Not watched</option><option value="watched">Watched</option></select></label>
        </fieldset>
        <p className="fx-small fx-muted">Length is film runtime or the longest known regular episode. Titles with an unknown length or rating are excluded when that filter is set.</p>
      </div>
      {user && mood.panel}
      {details.error && <div className="fx-watchlist-details-error" role="alert"><p>{details.error}</p><button type="button" className="fx-text-button" onClick={details.retry}>Retry filter details</button></div>}
      <div className="fx-watchlist-results-summary">
        <p role="status" aria-live="polite" aria-atomic="true">{mood.matches ? `${visible.length} ${visible.length === 1 ? 'match' : 'matches'} from ${selected.length}` : `${selected.length} of ${items.length}`} {(mood.matches ? selected.length : items.length) === 1 ? 'title' : 'titles'}</p>
        {hasFilters && <button type="button" className="fx-text-button" onClick={clear}><X size={16} aria-hidden="true"/>Clear search &amp; filters</button>}
      </div>
      <div id="watchlist-results" ref={results}>
        {count > 0 && !ready && details.loading ? <Loading layout="collection" label="Applying your watchlist filters…"/> : visible.length ? <>
          <div className="fx-collection">{visible.slice(0, page.limit).map(item => {
            const key = mediaKey(item), fit = mood.matches?.get(key);
            return <FilmCard key={key} film={item} saved onOpen={openTitle} onSave={actions.save} busy={actions.busyIds.has(key)}>
              {fit && <MatchReason fit={fit}/>}
            </FilmCard>;
          })}</div>
          <ShowMore controls="watchlist-results" label="Show more saved titles" limit={page.limit} total={visible.length} onMore={page.showMore}/>
        </> : mood.matches ?
          <Empty title="No matches for this mood">Try a different mood or <button type="button" className="fx-text-button" onClick={mood.clear}>return to your Watchlist</button>.</Empty> :
          <Empty title="No matching titles">Try another search or filter, or <button type="button" className="fx-text-button" onClick={clear}>clear search &amp; filters</button>.</Empty>}
      </div>
    </> : starter ? <EmptyWatchlist actions={actions}/> : <Empty title="Keep your next watch close">Search for a film above, then save it here for another night.</Empty>}
  </section>;
}
