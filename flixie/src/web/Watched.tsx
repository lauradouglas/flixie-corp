import {useState} from 'react';
import {History, MoreHorizontal, RefreshCw, Search, Star, X} from 'lucide-react';
import {useSession} from './auth';
import {Empty, ErrorState, Link, Loading, Poster, Sheet} from './components';
import {useLoad} from './hooks';
import {useWatchedPage} from './useWatchedPage';
import {diaryDateKey, diaryDateLabel} from './diaryDates';
import {ReviewReader} from './Diary';
import type {DiaryEntry, MediaKind} from './models';
import type {PageActions} from './pages';
import {titlePath} from './routing';
import {watchedDate, type WatchedSort, type WatchedTitle} from './watchedLibrary';
import './watched.css';

function Rating({value}: {value: number | null}) {
  return value === null ? <span className="fx-muted">No rating</span> : <span className="fx-watched-rating" aria-label={`Your rating: ${value.toFixed(1)} out of 10`}><Star size={15} aria-hidden="true"/>{value.toFixed(1)}/10</span>;
}

export default function WatchedPage({actions, revision}: {actions: PageActions; revision: number}) {
  const [query, setQuery] = useState(''), [kind, setKind] = useState<MediaKind>('movie'), [sort, setSort] = useState<WatchedSort>('dateDesc');
  const [menu, setMenu] = useState<WatchedTitle | null>(null), [history, setHistory] = useState<WatchedTitle | null>(null), [review, setReview] = useState<DiaryEntry | null>(null);
  const result = useWatchedPage({query, kind, sort}, revision);
  const {selected, visible, hasMore, data, loadingMore, searching, moreError, loadMore} = result;
  const total = data?.total ?? 0;
  const noun = kind === 'movie' ? 'film' : 'show';
  const count = query.trim()
    ? `${selected.length}${data?.nextCursor ? '+' : ''} ${selected.length === 1 && !data?.nextCursor ? 'match' : 'matches'}`
    : `${total} ${noun}${total === 1 ? '' : 's'} watched`;
  function log(item: WatchedTitle) {
    setMenu(null);
    actions.open(item.film.kind === 'movie' ? {type: 'log', film: item.film} : {type: 'rate-show', film: item.film});
  }
  return <section className="fx-watched-page" aria-label="Watched">
    <div className="fx-watched-toolbar">
      <label className="fx-watched-search">Search watched titles<span><Search size={18} aria-hidden="true"/><input type="search" maxLength={500} value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search watched ${kind === 'movie' ? 'films' : 'shows'}`} aria-controls="watched-results"/>{query && <button type="button" aria-label="Clear watched search" onClick={() => setQuery('')}><X size={18}/></button>}</span></label>
      <div className="fx-watched-types" role="group" aria-label="Watched title type">{([['movie', 'Films'], ['show', 'Shows']] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}</div>
      <label>Sort by<select value={sort} onChange={event => setSort(event.target.value as WatchedSort)}><option value="dateDesc">Newest first</option><option value="dateAsc">Oldest first</option><option value="titleAsc">Title A–Z</option><option value="titleDesc">Title Z–A</option></select></label>
      <button type="button" className="fx-icon-button" aria-label="Refresh watch history" disabled={result.loading || result.refreshing || loadingMore || searching} onClick={result.retry}><RefreshCw size={20}/></button>
    </div>
    {result.loading ? <Loading layout="posterRows" label="Loading your watch history…"/> : result.error ? <ErrorState message={result.error} retry={result.retry}/> : <>
      {result.refreshError && <ErrorState message={result.refreshError} retry={result.retry}/>}
      <p className="fx-watched-count fx-muted" role="status" aria-live="polite">{searching ? 'Searching…' : count}</p>
      <div id="watched-results">{visible.length ? <ul className="fx-watched-list">{visible.map(item => <li key={`${item.film.kind}:${item.film.id}`}>
        <article className="fx-watched-row">
          <Link to={titlePath(item.film.id, item.film.kind)} className="fx-watched-poster" aria-label={`View ${item.film.title}`}><Poster film={item.film}/></Link>
          <div className="fx-watched-copy"><div className="fx-watched-title"><div><h2><Link to={titlePath(item.film.id, item.film.kind)}>{item.film.title}</Link></h2><p className="fx-watched-date fx-muted">{watchedDate(item)}</p></div><button type="button" className="fx-icon-button" aria-label={`Actions for ${item.film.title}`} onClick={() => setMenu(item)}><MoreHorizontal size={20}/></button></div>
            <div className="fx-watched-metadata"><Rating value={item.rating}/>{item.watchCount !== null && item.watchCount > 1 && <button type="button" className="fx-text-button" onClick={() => setHistory(item)}><History size={16} aria-hidden="true"/>{item.watchCount} watches</button>}{item.reviewed && <span className="fx-muted">Reviewed</span>}</div>
          </div>
        </article>
      </li>)}</ul> : <Empty title={query ? 'No matching titles' : 'No watch history yet'}>{query ? 'Try a different title or clear your search.' : `Your watched ${kind === 'movie' ? 'films' : 'shows'} will appear here.`}</Empty>}</div>
      {moreError ? <ErrorState message={moreError} retry={loadMore}/> : hasMore &&
        <button type="button" className="fx-button fx-watched-more" disabled={loadingMore || result.refreshing || searching}
          aria-controls="watched-results" onClick={loadMore}>{loadingMore ? 'Loading…' : `Load more ${noun}s`}</button>}
    </>}
    {menu && <Sheet title={menu.film.title} description="Watch actions" onClose={() => setMenu(null)} className="fx-watched-actions">
      <div className="fx-watched-action-list"><Link to={titlePath(menu.film.id, menu.film.kind)} className="fx-text-button" onNavigate={() => setMenu(null)}>View {menu.film.kind === 'movie' ? 'film' : 'show'} details</Link>{menu.film.kind === 'movie' && <button type="button" className="fx-text-button" onClick={() => {setHistory(menu); setMenu(null);}}>Watch history</button>}<button type="button" className="fx-text-button" onClick={() => log(menu)}>{menu.film.kind === 'movie' ? 'Log another watch' : 'Rate this show'}</button></div>
    </Sheet>}
    {history && <FilmHistory item={history} revision={revision} onClose={() => setHistory(null)}
      onReview={setReview} onLog={() => {log(history); setHistory(null);}}/>}
    {review && <ReviewReader entry={review} onClose={() => setReview(null)}/>}
  </section>;
}

function FilmHistory({item, revision, onClose, onReview, onLog}: {
  item: WatchedTitle; revision: number; onClose: () => void; onReview: (entry: DiaryEntry) => void; onLog: () => void;
}) {
  const {api, user} = useSession();
  const {externalId: uid, id: owner} = user!;
  const result = useLoad(JSON.stringify([uid, owner, item.film.id, revision]),
    signal => api.movieWatchHistory(uid, owner, item.film.id, signal));
  const entries = result.data ?? [];
  return <Sheet title={item.film.title} description="Your history with this film" onClose={onClose} className="fx-watched-history">
    {result.loading ? <Loading layout="rows" label="Loading your viewings…" count={2}/>
      : result.error ? <ErrorState message={result.error} retry={result.retry}/>
      : entries.length ? <ol className="fx-watched-entries">{entries.map(entry => {
        const date = diaryDateKey(entry.watchedAt);
        return <li key={entry.id}><h3>{date ? <time dateTime={date}>{diaryDateLabel(date)}</time> : 'Date unsure'}</h3><div className="fx-watched-metadata"><Rating value={entry.rating}/>{entry.watchedAtCinema && <span>At the cinema</span>}</div>{entry.notes && <p className="fx-watched-note">{entry.notes}</p>}{entry.review && <button type="button" className="fx-text-button" onClick={() => onReview(entry)}>Read your review{entry.review.containsSpoilers ? ' · Spoilers' : ''}</button>}</li>;
      })}</ol> : <p>{watchedDate(item)}. This title is in your watched collection; no individual viewings have been logged.</p>}
    <button type="button" className="fx-button" onClick={onLog}>Log another watch</button>
  </Sheet>;
}
