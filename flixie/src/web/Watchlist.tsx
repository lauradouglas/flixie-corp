import {useMobileTask} from './useMobileTask';
import EmptyWatchlist from './EmptyWatchlist';
import { usePhoneViewport } from './phoneViewport';
import {useWatchlistExtras} from './WatchlistExtras';
import LibraryView from './PhoneLibrary';
import PhonePairs from './PhonePairs';
import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { Search, UsersRound, Plus, SlidersHorizontal } from 'lucide-react';
import { useSession } from './auth';
import { Empty, ErrorState, Link, Loading } from './components';
import { useWatchlistItems, type WatchlistLibrary } from './useWatchlistLibrary';
import type { PageActions } from './pages';
import {
  watchlistFilterCount,
  watchlistOptions,
  watchlistSorts,
  type WatchlistFilters,
} from './watchlistSelection';
import './watchlist.css';
import WatchedPage from './Watched';
import { navigate } from './routing';
import { useWatchlistPosition } from './watchlistPosition';

interface Props {
  library: WatchlistLibrary;
  actions: PageActions;
  revision?: number;
  historyRevision?: number;
  showWatched?: boolean;
}
export default function WatchlistPage(props: Props) {
  const { user } = useSession();
  return <WatchlistContent key={`${user?.externalId ?? 'guest'}:${user?.id ?? ''}`} {...props} />;
}
function WatchlistContent(props: Props) {
  const phone = usePhoneViewport();
  const mobile = useMobileTask();
  const [pair, setPair] = useState(false);
  const [watched, setWatched] = useState(
    props.showWatched ?? new URLSearchParams(window.location.search).get('view') === 'watched',
  );
  const [savedMounted,setSavedMounted] = useState(!watched);
  const [historyMounted, setHistoryMounted] = useState(watched);
  // Keep the user's filters mounted, but defer any invalidation until they return.
  const historyRevision = props.historyRevision ?? props.revision ?? 0;
  const [lastVisible, setLastVisible] = useState(historyRevision);
  useEffect(() => {
    if (watched) {setHistoryMounted(true);setLastVisible(historyRevision);}
    else setSavedMounted(true);
  }, [watched, historyRevision]);
  useEffect(() => {
    if (props.showWatched !== undefined) setWatched(props.showWatched);
  }, [props.showWatched]);
  const shared = pair && !watched;
  const starter = mobile && !watched && !shared && !props.library.loading && !props.library.error && props.library.data?.length===0;
  function changeView(value: boolean) {
    setPair(false);
    setWatched(value);
    if (value) setHistoryMounted(true);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('view', 'watched');
    else url.searchParams.delete('view');
    navigate(url.pathname + url.search, true);
  }
  return (
    <section aria-label="Your library" className={phone ? undefined : 'fxd fxd-library'}>
      <h1 className="fx-sr-only">{watched ? 'Watched' : shared ? 'Saved for us' : 'Watchlist'}</h1>
      <div className={phone ? undefined : 'fx-library-heading'}>
        <div
          className={phone ? 'fxp fxp-tabs fxp-library-switch' : 'fx-library-switch fxd-tabs'}
          role="group"
          aria-label="Library view"
        >
          <button aria-pressed={!watched && !shared} onClick={() => changeView(false)}>
            Watchlist
          </button>
          <button
            aria-pressed={shared}
            onClick={() => {
              changeView(false);
              setPair(true);
            }}
          >
            Saved for us
          </button>
          <button aria-pressed={watched} onClick={() => changeView(true)}>
            Watched
          </button>
        </div>
        {!phone && (
          <>
            <button
              className="fx-icon-button"
              title="Pick together"
              aria-label="Pick together"
              onClick={() => props.actions.open({ type: 'picker', together: true })}
            >
              <UsersRound size={20} />
            </button>
            <Link to="/app/search" className="fx-button fx-primary">
              <Plus size={18} />
              Add title
            </Link>
          </>
        )}
      </div>
      {(historyMounted || watched) && (
        <div className="fx-library-view" hidden={!watched}>
          <WatchedPage actions={props.actions} revision={watched ? historyRevision : lastVisible} />
        </div>
      )}
      {(savedMounted || !watched) && <div className="fx-library-view" hidden={watched || shared}>
        {starter ? <EmptyWatchlist actions={props.actions}/> : <SavedWatchlist {...props} active={!watched && !shared} phone={phone} />}
      </div>}
      {shared && <PhonePairs actions={props.actions} items={props.library.data ?? []} />}
    </section>
  );
}
function SavedWatchlist({
  library,
  actions,
  revision = 0,
  phone,
  active,
}: Props & { phone: boolean; active: boolean }) {
  const { user } = useSession();
  const filterId = useId();
  const details = useWatchlistItems(library, user, revision);
  const { items, ready } = details;
  const { filters, setFilters, expanded, setExpanded, results, openTitle, limit, showMore } = useWatchlistPosition(
    library.loading || details.loading || !!library.error,
  );
  const extra=useWatchlistExtras(items,filters,setFilters);
  const options = watchlistOptions(items);
  const count = watchlistFilterCount(filters);
  function change<K extends keyof WatchlistFilters>(key: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFilters({ ...filters, [key]: event.target.value });
  }
  const controls = (
    <div id={filterId} className="fx-watchlist-filter-panel" hidden={!phone && !expanded}>
      {!ready && (
        <p className="fx-small fx-muted" role="status">
          {details.error
            ? 'Search, type and title sorting are available. Other filters need title details.'
            : 'Loading details for your filters…'}
        </p>
      )}
      {!phone && (
        <div className="fxd-sort">
          <label>
            Type
            <select value={filters.media} onChange={change('media')}>
              <option value="all">Films &amp; TV</option>
              <option value="movie">Films</option>
              <option value="show">TV shows</option>
            </select>
          </label>
          <label>
            Sort by
            <select value={filters.sort} onChange={change('sort')}>
              {watchlistSorts.map(([value, label]) => (
                <option
                  key={value}
                  value={value}
                  disabled={!ready && !['recent', 'titleAsc', 'titleDesc'].includes(value)}
                >
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <fieldset disabled={!ready}>
        <legend className="fx-sr-only">Watchlist filters</legend>
        <label>
          Genre
          <select value={filters.genre} onChange={change('genre')}>
            <option value="">All genres</option>
            {options.genres.map((genre) => (
              <option key={genre}>{genre}</option>
            ))}
          </select>
        </label>
        <label>
          Release year
          <select value={filters.year} onChange={change('year')}>
            <option value="">All years</option>
            {options.years.map((year) => (
              <option key={year}>{year}</option>
            ))}
          </select>
        </label>
        <label>
          Minimum rating
          <select value={filters.minimumRating} onChange={change('minimumRating')}>
            <option value="">Any rating</option>
            {[5, 6, 7, 8].map((score) => (
              <option key={score} value={score}>
                {score}+ /10
              </option>
            ))}
          </select>
        </label>
        <label>
          Maximum length
          <select value={filters.maximumRuntime} onChange={change('maximumRuntime')}>
            <option value="">Any length</option>
            {[30, 45, 60, 90, 120, 150].map((minutes) => (
              <option key={minutes} value={minutes}>
                Up to {minutes} min
              </option>
            ))}
          </select>
        </label>
        <label>
          Release
          <select value={filters.release} onChange={change('release')}>
            <option value="">Any release</option>
            <option value="released">Released</option>
            <option value="upcoming">Coming soon</option>
            <option value="unknown">Date unknown</option>
          </select>
        </label>
        <label>
          Watch status
          <select value={filters.watched} onChange={change('watched')}>
            <option value="">All saved titles</option>
            <option value="unwatched">Not watched</option>
            <option value="watched">Watched</option>
          </select>
        </label>
      {extra.controls}
      </fieldset>
      {phone&&extra.notice}
      <p className="fx-small fx-muted">
        Length is film runtime or the longest known regular episode. Titles with an unknown length or rating
        are excluded when that filter is set.
      </p>
    </div>
  );
  const notice = (
    <>
      {extra.notice}
      {details.error && (
        <div className="fx-watchlist-details-error" role="alert">
          <p>{details.error}</p>
          <button type="button" className="fx-text-button" onClick={details.retry}>
            Retry filter details
          </button>
        </div>
      )}
    </>
  );
  if (library.loading) return <Loading layout="collection" label="Loading your watchlist…" />;
  if (library.error) return <ErrorState message={library.error} retry={library.retry} />;
  if (!items.length)
    return (
      <Empty title="Keep your next watch close">
        <Link className="fx-text-button" to="/app/search">
          Find films and shows to save
        </Link>
      </Empty>
    );
  const desktopTools = !phone && (
    <>
      <div className="fxp-tools">
        <label className="fx-watchlist-search">
          Search your watchlist
          <span className="fxp-field">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              value={filters.query}
              onChange={change('query')}
              placeholder="Search watchlist"
              aria-controls="watchlist-results"
            />
          </span>
        </label>
        <button
          type="button"
          className="fx-button fx-watchlist-filter-toggle"
          aria-expanded={expanded}
          aria-controls={filterId}
          onClick={() => setExpanded((value) => !value)}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          Sort &amp; filter{count > 0 ? ' (' + count + ')' : ''}
        </button>
      </div>
      {controls}
    </>
  );
  return (
    <section className={phone ? undefined : 'fx-watchlist-page'} aria-label="Watchlist">
      <LibraryView
        {...{
          items, limit, showMore, revision,
          matches:extra.matches,
          checking:extra.loading,
          actions,
          ready,
          filters,
          setFilters,
          controls,
          notice,
          results,
          openTitle,
          active,
          desktopTools,
        }}
      />
    </section>
  );
}
