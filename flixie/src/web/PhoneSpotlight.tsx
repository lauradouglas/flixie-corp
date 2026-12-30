import { useContext, useState, type ReactNode } from 'react';
import { Bookmark, Check, ChevronRight, Heart, TrendingUp, Tv } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, Link, Poster, Sheet } from './components';
import { useFilmScores } from './filmScores';
import { useLoad } from './hooks';
import { FriendRows } from './MovieFriends';
import { phoneDuration, SaveTitle, Score } from './PhoneBrowse';
import { discoveryYear } from './publicDiscovery';
import { titlePath } from './routing';
import { backdropPath, TitleArtwork } from './TitlePresentation';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import type { Film } from './models';
import type { PageActions } from './pages';

// The regional list can omit a backdrop. Fetch only the visible public title.
export function GuestSpotlight({film, index, actions}: {film: Film; index: number; actions: PageActions}) {
  const {api} = useSession();
  const path = backdropPath(film);
  const details = useLoad(`guest-art:${film.id}:${path}`, async signal =>
    path ? null : api.title(film.id, film.kind, signal));
  const featured = details.data?.id === film.id ? details.data : film;
  return <PhoneSpotlight film={featured} index={index} actions={actions} canSave
    artwork={<TitleArtwork film={featured}/>}/>;
}

function TrendingFriends({film, index}: {film: Film; index: number}) {
  const {api, user} = useSession();
  const cache = useContext(MemberCache);
  const [open, setOpen] = useState(false);
  const activity = useMemberFeed(cache?.trendingFriends[index],
    `trending-friends:${user?.id}:${film.id}`, async signal => {
      if (!user) return [];
      const {friends} = await api.titleFriends(film.id, film.kind, signal);
      return friends.filter(person => person.onWatchlist || person.favourite);
    });
  const friends = activity.data ?? [];
  const saved = friends.filter(f => f.onWatchlist).length;
  const favourites = friends.filter(f => f.favourite).length;
  if (!friends.length) return <div className="fxp-chart-friends">
    {activity.error ? <button type="button" onClick={activity.retry}>Retry friends’ activity</button>
      : activity.loading ? <span aria-busy="true">Checking friends’ activity…</span>
      : 'No friends’ watchlists or favourites yet'}
  </div>;
  return <>
    <button type="button" className="fxp-chart-friends" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <span className="fxp-chart-faces" aria-hidden="true">
        {friends.slice(0, 3).map(({person}) => <Avatar key={person.id} person={person} small/>)}
      </span>
      <span className="fxp-chart-signals">
        {saved > 0 && <span><Bookmark size={15} aria-hidden="true"/>{saved} on watchlist</span>}
        {favourites > 0 && <span><Heart size={15} aria-hidden="true"/>{favourites} favourited</span>}
      </span>
      <ChevronRight size={16} aria-hidden="true"/>
    </button>
    {open && <Sheet title={'Friends’ activity on ' + film.title} onClose={() => setOpen(false)}>
      <FriendRows friends={friends} hideScores close={() => setOpen(false)}/>
    </Sheet>}
  </>;
}

export function PhoneSpotlight({film, index, actions, artwork, weekly = false, canSave, rotating = false}: {
  film: Film; index: number; actions: PageActions; artwork: ReactNode;
  weekly?: boolean; canSave: boolean; rotating?: boolean;
}) {
  const Heading = weekly ? 'h2' : 'h3';
  const visible = useFilmScores().visible(film);
  const genre = film.genres[0];
  const year = discoveryYear(film.releaseDate);
  const duration = phoneDuration(film.runtime);
  const summary = film.overview.trim() || film.tagline.trim();
  return <div className="fxp-spotlight">
    <div className="fxp-backdrop">{artwork}</div>
    <div className="fxp-chart-top">
      <span><TrendingUp size={16} aria-hidden="true"/>No. {index + 1}{weekly && ' this week'}</span>
      {weekly && <button type="button" onClick={() => actions.open({type:'log', film})}>
        <Check size={16} aria-hidden="true"/>Log watch
      </button>}
    </div>
    <div aria-live={rotating ? 'off' : 'polite'}>
      <Link className="fxp-spotlight-link" to={titlePath(film.id, film.kind)}>
        <div className="fxp-spotlight-info">
          <Poster film={film}/>
          <div>
            <Heading>{film.title}</Heading>
            <div className="fxp-spotlight-meta">
              {visible ? <Score film={film}/> : <span>Rate to see score</span>}
              {year && <span>{year}</span>}
              {duration && <span>{duration}</span>}
              {genre && genre !== 'Unknown' && <span>{genre === 'Science Fiction' ? 'Sci-Fi' : genre}</span>}
            </div>
          </div>
        </div>
        {summary && <p>{summary}</p>}
      </Link>
    </div>
    <div className="fxp-spotlight-actions">
      {canSave && <SaveTitle film={film} actions={actions}/>}
      <button type="button" className="fx-button" onClick={() => actions.open({type:'options',film})}>
        <Tv size={17} aria-hidden="true"/>Where to watch
      </button>
    </div>
    {weekly && <TrendingFriends key={film.id} film={film} index={index}/>}
  </div>;
}
