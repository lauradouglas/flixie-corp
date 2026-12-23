import {useContext, useState} from 'react';
import {History, MoreHorizontal, RefreshCw, Search, Star, X} from 'lucide-react';
import {useSession} from './auth';
import {Empty, ErrorState, Link, Loading, Poster, Sheet} from './components';
import {MemberCache, useMemberFeed} from './useMemberFeed';
import {diaryDateKey, diaryDateLabel} from './diaryDates';
import {ReviewReader} from './Diary';
import type {DiaryEntry, MediaKind} from './models';
import type {PageActions} from './pages';
import {titlePath} from './routing';
import {selectWatched, watchedDate, type WatchedSort, type WatchedTitle} from './watchedLibrary';
import './watched.css';

function Rating({value}: {value: number | null}) {
  return value === null ? <span className="fx-muted">No rating</span> : <span className="fx-watched-rating" aria-label={`Your rating: ${value.toFixed(1)} out of 10`}><Star size={15} aria-hidden="true"/>{value.toFixed(1)}/10</span>;
}

export default function WatchedPage({actions, revision}: {actions: PageActions; revision: number}) {
  const {api, user} = useSession();
  const cache = useContext(MemberCache);
  const result = useMemberFeed(cache?.watched, user!.id,
    signal => api.watchedLibrary(user!.externalId, user!.id, signal), revision);
  const [query, setQuery] = useState(''), [kind, setKind] = useState<MediaKind>('movie'), [sort, setSort] = useState<WatchedSort>('dateDesc');
  const [menu, setMenu] = useState<WatchedTitle | null>(null), [history, setHistory] = useState<WatchedTitle | null>(null), [review, setReview] = useState<DiaryEntry | null>(null);
  const items = result.data ?? [], selected = selectWatched(items, query, kind, sort);
  function log(item: WatchedTitle) {
    setMenu(null);
    actions.open(item.film.kind === 'movie' ? {type: 'log', film: item.film} : {type: 'rate-show', film: item.film});
  }
  return <section className="fx-watched-page" aria-label="Watched">
    <div className="fx-watched-toolbar">
      <label className="fx-watched-search">Search watched titles<span><Search size={18} aria-hidden="true"/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search watched ${kind === 'movie' ? 'films' : 'shows'}`} aria-controls="watched-results"/>{query && <button type="button" aria-label="Clear watched search" onClick={() => setQuery('')}><X size={18}/></button>}</span></label>
      <div className="fx-watched-types" role="group" aria-label="Watched title type">{([['movie', 'Films'], ['show', 'Shows']] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}</div>
      <label>Sort by<select value={sort} onChange={event => setSort(event.target.value as WatchedSort)}><option value="dateDesc">Newest first</option><option value="dateAsc">Oldest first</option><option value="titleAsc">Title A–Z</option><option value="titleDesc">Title Z–A</option></select></label>
      <button type="button" className="fx-icon-button" aria-label="Refresh watch history" disabled={result.loading || result.refreshing} onClick={result.retry}><RefreshCw size={20}/></button>
    </div>
    {result.loading ? <Loading layout="posterRows" label="Loading your watch history…"/> : result.error ? <ErrorState message={result.error} retry={result.retry}/> : <>
      <p className="fx-watched-count fx-muted" role="status" aria-live="polite">{selected.length} {kind === 'movie' ? selected.length === 1 ? 'film' : 'films' : selected.length === 1 ? 'show' : 'shows'} watched</p>
      <div id="watched-results">{selected.length ? <ul className="fx-watched-list">{selected.map(item => <li key={`${item.film.kind}:${item.film.id}`}>
        <article className="fx-watched-row">
          <Link to={titlePath(item.film.id, item.film.kind)} className="fx-watched-poster" aria-label={`View ${item.film.title}`}><Poster film={item.film}/></Link>
          <div className="fx-watched-copy"><div className="fx-watched-title"><div><h2><Link to={titlePath(item.film.id, item.film.kind)}>{item.film.title}</Link></h2><p className="fx-watched-date fx-muted">{watchedDate(item)}</p></div><button type="button" className="fx-icon-button" aria-label={`Actions for ${item.film.title}`} onClick={() => setMenu(item)}><MoreHorizontal size={20}/></button></div>
            <div className="fx-watched-metadata"><Rating value={item.rating}/>{item.entries.length > 1 && <button type="button" className="fx-text-button" onClick={() => setHistory(item)}><History size={16} aria-hidden="true"/>{item.entries.length} watches</button>}{item.entries.some(entry => entry.review) && <span className="fx-muted">Reviewed</span>}</div>
          </div>
        </article>
      </li>)}</ul> : <Empty title={query ? 'No matching titles' : 'No watch history yet'}>{query ? 'Try a different title or clear your search.' : `Your watched ${kind === 'movie' ? 'films' : 'shows'} will appear here.`}</Empty>}</div>
    </>}
    {menu && <Sheet title={menu.film.title} description="Watch actions" onClose={() => setMenu(null)} className="fx-watched-actions">
      <div className="fx-watched-action-list"><Link to={titlePath(menu.film.id, menu.film.kind)} className="fx-text-button" onNavigate={() => setMenu(null)}>View {menu.film.kind === 'movie' ? 'film' : 'show'} details</Link>{menu.film.kind === 'movie' && <button type="button" className="fx-text-button" onClick={() => {setHistory(menu); setMenu(null);}}>Watch history</button>}<button type="button" className="fx-text-button" onClick={() => log(menu)}>{menu.film.kind === 'movie' ? 'Log another watch' : 'Rate this show'}</button></div>
    </Sheet>}
    {history && <Sheet title={history.film.title} description="Your history with this film" onClose={() => setHistory(null)} className="fx-watched-history">
      {history.entries.length ? <ol className="fx-watched-entries">{history.entries.map(entry => {
        const date = diaryDateKey(entry.watchedAt);
        return <li key={entry.id}><h3>{date ? <time dateTime={date}>{diaryDateLabel(date)}</time> : 'Date unsure'}</h3><div className="fx-watched-metadata"><Rating value={entry.rating}/>{entry.watchedAtCinema && <span>At the cinema</span>}</div>{entry.notes && <p className="fx-watched-note">{entry.notes}</p>}{entry.review && <button type="button" className="fx-text-button" onClick={() => setReview(entry)}>Read your review{entry.review.containsSpoilers ? ' · Spoilers' : ''}</button>}</li>;
      })}</ol> : <p>{watchedDate(history)}. This title is in your watched collection; no individual viewings have been logged.</p>}
      <button type="button" className="fx-button" onClick={() => {log(history); setHistory(null);}}>Log another watch</button>
    </Sheet>}
    {review && <ReviewReader entry={review} onClose={() => setReview(null)}/>}
  </section>;
}
