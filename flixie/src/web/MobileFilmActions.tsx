import {Bookmark, Check, ChevronRight, RotateCcw, Star, UserRoundPlus} from 'lucide-react';
import {Link} from './components';
import {diaryDateKey, diaryDateLabel} from './diaryDates';
import {useLoad} from './hooks';
import {TitleLists} from './TitleLists';
import {SaveForUs, WatchSoon} from './TitleWatchlistShortcuts';
import type {EpisodeShortcut} from './ShowEpisodesSection';
import {TitlePickTeaser} from '../editorial/GuideNavigation';
import {AnalyticsSpace} from '../components/WebsiteAnalyticsChoice';
import {websiteAnalytics} from '../websiteAnalytics';
import {useSession} from './auth';
import {mediaKey, type Film} from './models';
import type {PageActions} from './pages';
import {ProviderOverview} from './ProviderOverview';
import type {TitleViewing} from './useTitleViewing';
import TitleFavourite from './TitleFavourite';

type Props = {
  film: Film;
  actions: PageActions;
  rating?: number | null;
  saved?: boolean;
  checking?: boolean;
  retry?: () => void;
  revision: number;
  onRated: () => void;
  episode?: EpisodeShortcut;
};

export default function MobileTitleActions({film, actions, rating, saved, checking, retry, revision, onRated, episode}: Props) {
  const {api, user} = useSession();
  const movie = film.kind === 'movie';
  const history = useLoad(`watches:${user!.externalId}:${user!.id}:${film.id}:${revision}`, signal =>
    movie ? api.movieWatchHistory(user!.externalId, user!.id, film.id, signal) : Promise.resolve([]));
  const entries = history.data ?? [];
  const latest = entries[0];
  const date = diaryDateKey(latest?.watchedAt);
  const score = latest?.rating ?? rating;
  const busy = actions.busyIds.has(mediaKey(film));
  const label = checking ? 'Checking watchlist' : retry ? 'Retry loading watchlist' :
    saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`;
  const next = episode?.next;
  const rateShow = <button type="button" className={'fx-button fx-title-rate' + (next ? '' : ' fx-primary')}
    data-rated={rating != null} aria-label={rating != null ? `Your rating: ${rating} out of 10. Edit rating for ${film.title}` : 'Rate show'}
    onClick={() => actions.open({type:'rate-show', film, onSaved:onRated})}>
    <Star size={21} fill={!next || rating != null ? 'currentColor' : 'none'} aria-hidden="true"/>
    {rating != null ? `Your ${rating}/10` : 'Rate show'}
  </button>;
  return <>
    {movie && (latest ? <Link className="fx-title-history" to={'/app/diary?entry=' + encodeURIComponent(latest.id)}>
      <span>
        <strong>{entries.length === 1 ? 'Watched once' : entries.length === 2 ? 'Watched twice' : `Watched ${entries.length} times`}</strong>
        {score != null && <b>{latest.rating == null && 'Previous rating '}<Star size={16} fill="currentColor" aria-label="Your rating"/>{score}/10</b>}
        <small>{date ? 'Last watched ' + diaryDateLabel(date, {day:'numeric', month:'short', year:'numeric'}) : 'Watch date not saved'}
          {latest.recommended != null && (latest.recommended ? ' · Recommended' : ' · Wouldn’t recommend')}</small>
      </span>
      <ChevronRight size={20} aria-hidden="true"/>
    </Link> : rating != null && <p className="fx-personal-score">Your rating · {rating}/10</p>)}
    {history.error && <button type="button" className="fx-text-button" onClick={history.retry}>Retry watch history</button>}
    <div className="fx-film-pair" data-episode={!!next} role="group" aria-label={movie ? 'Film actions' : 'Show actions'}>
      {movie ? <button type="button" className="fx-button fx-primary fx-title-rate" onClick={() => {
        websiteAnalytics().capture('website_log_and_rate_clicked', {is_authenticated:true});
        actions.open({type:'log', film});
      }}>
        {latest ? <RotateCcw size={21} aria-hidden="true"/> : <Star size={21} fill="currentColor" aria-hidden="true"/>}
        {latest ? 'Log again' : history.loading || history.error ? 'Log watch' : 'Rate & log'}
      </button> : next ? <button type="button" className="fx-button fx-primary fx-title-episode"
        disabled={episode.disabled} aria-label={`Mark season ${next.season} episode ${next.number} watched`} onClick={episode.markWatched}>
        <Check size={21} aria-hidden="true"/>
        {episode.saving ? 'Saving…' : <><span>Mark E{next.number} watched</span><span>Log E{next.number}</span></>}
      </button> : rateShow}
      <button type="button" className="fx-button fx-title-watchlist" aria-label={label}
        aria-pressed={saved} aria-busy={checking || busy} disabled={checking || busy}
        onClick={retry ?? (() => {
          if (!saved && movie) websiteAnalytics().capture('website_watchlist_clicked', {is_authenticated:true});
          void actions.save(film, !saved);
        })}>
        <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} aria-hidden="true"/>
        {retry ? 'Retry' : busy ? (saved ? 'Removing…' : 'Saving…') : saved ? 'Saved' : 'Watchlist'}
      </button>
    </div>
    {episode?.error && <p className="fx-form-error" role="alert">{episode.error}</p>}
    <div className="fx-film-more" data-saved={!!saved}>
      {next && rateShow}
      <TitleFavourite film={film} actions={actions}/>
      <TitleLists film={film} notify={actions.toast} compact/>
      {movie && <button type="button" className="fx-button fx-mobile-plan" aria-label="Watch with someone"
        onClick={() => actions.open({type:'plan-film', film})}>
        <UserRoundPlus size={22} aria-hidden="true"/><span>Plan</span><span>Watch with someone</span>
      </button>}
      <SaveForUs film={film} saved={saved} actions={actions} disabled={!!checking || !!retry || busy}/>
      {movie && saved && <WatchSoon film={film} actions={actions}/>}
    </div>
  </>;
}

export function MobileFilmAvailability({film, actions, viewing}: Pick<Props, 'film' | 'actions'> & {viewing: TitleViewing}) {
  const {user} = useSession();
  return <div className="fx-film-availability">
    <ProviderOverview compact film={film} viewing={viewing}
      onOptions={viewing => {
        websiteAnalytics().capture('website_where_to_watch_opened', {is_authenticated:Boolean(user)});
        actions.open({type:'options', film, viewing});
      }}
      onSignIn={() => actions.open({type:'login'})}/>
    <TitlePickTeaser path={`/movies/${film.id}`}/>
    <AnalyticsSpace/>
  </div>;
}
