import {BookmarkPlus} from 'lucide-react';
import {AnalyticsSpace} from '../components/WebsiteAnalyticsChoice';
import {useSession} from './auth';
import {Link, Poster} from './components';
import {useLoad} from './hooks';
import {MobileTitleSearch} from './MobileHomeSearch';
import {mediaKey} from './models';
import type {PageActions} from './pages';
import {discoveryCountry, discoverySnapshot, discoveryYear} from './publicDiscovery';
import {titlePath} from './routing';

export default function EmptyWatchlist({actions}: {actions: PageActions}) {
  const {user, api} = useSession();
  const country = discoveryCountry(user?.country);
  const feed = useLoad('starter-films:' + country, async signal => api.discovery('movie', signal, country));
  const popular = feed.data?.filter(item => item.posterPath).slice(0, 3) ?? [];
  const picks = popular.length === 3 ? popular : [
    ...popular,
    ...discoverySnapshot.movies.filter(movie => movie.posterPath && !popular.some(item => item.id === movie.id)),
  ].slice(0, 3);

  return <div className="fx-starter-list">
    <h2>What do you want to watch?</h2>
    <p>Your watchlist syncs with the Flixie app.</p>
    <div className="fx-home-mobile"><MobileTitleSearch/></div>
    <h3>{feed.loading || popular.length === 3 ? 'Popular films' : 'Films to try'}</h3>
    {feed.loading ? <div className="fx-starter-films" aria-label="Loading popular films" role="status">
      {[0,1,2].map(id => <div className="fx-starter-loading" key={id}/>)}
    </div> : <div className="fx-starter-films">
      {picks.map(item => <article key={item.id}>
        <Link to={titlePath(item.id)} aria-label={`View ${item.title}`}>
          <Poster film={item}/>
          <strong>{item.title}</strong>
          <small>{discoveryYear(item.releaseDate)}</small>
        </Link>
        <button type="button" className="fx-button" disabled={actions.busyIds.size > 0}
          aria-label={`Save ${item.title} to watchlist`} onClick={() => void actions.save(item, true)}>
          <BookmarkPlus size={16} aria-hidden="true"/>{actions.busyIds.has(mediaKey(item)) ? 'Saving…' : 'Save'}
        </button>
      </article>)}
    </div>}
    <AnalyticsSpace/>
  </div>;
}
