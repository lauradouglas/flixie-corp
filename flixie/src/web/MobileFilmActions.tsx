import {Bookmark, Share2, Star} from 'lucide-react';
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
  share: () => void;
};

export default function MobileFilmActions({film, actions, rating, saved, checking, retry, share}: Props) {
  const {user} = useSession();
  const busy = actions.busyIds.has(mediaKey(film));
  const audience = {is_authenticated:Boolean(user)};
  const label = checking ? 'Checking watchlist' : retry ? 'Retry loading watchlist' :
    saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`;
  return <div className="fx-film-controls">
    <div className="fx-film-pair" role="group" aria-label="Film actions">
      <button type="button" className="fx-button fx-primary fx-title-rate"
        onClick={() => {
          websiteAnalytics().capture('website_log_and_rate_clicked', audience);
          actions.open(user ? {type:'log', film} : {type:'login', log:film});
        }}>
        <Star size={21} fill="currentColor" aria-hidden="true"/>
        {rating == null ? 'Log & rate' : <span>Log &amp; rate <small>Your rating · {rating}/10</small></span>}
      </button>
      <button type="button" className="fx-button fx-title-watchlist" aria-label={label}
        aria-pressed={saved} aria-busy={checking || busy} disabled={checking || busy}
        onClick={retry ?? (() => {
          if (!saved) websiteAnalytics().capture('website_watchlist_clicked', audience);
          void actions.save(film, !saved);
        })}>
        <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} aria-hidden="true"/>
        {retry ? 'Retry' : busy ? (saved ? 'Removing…' : 'Saving…') : saved ? 'Saved' : 'Watchlist'}
      </button>
    </div>
    <div className="fx-film-more">
      <TitleFavourite key={`${user?.id}:${film.id}`} film={film} actions={actions}/>
      <button type="button" className="fx-button fx-title-share" aria-label={`Share ${film.title}`} onClick={share}>
        <Share2 size={18} aria-hidden="true"/>Share
      </button>
    </div>
  </div>;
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
