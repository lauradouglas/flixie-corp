import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowRight, BookmarkCheck, BookmarkPlus, Check, Clock3, MapPin, TrendingUp, Tv } from 'lucide-react';
import { useSession } from './auth';
import { AvatarLink, FilmMeta, Link, Poster } from './components';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import { imageUrl, object, type Film, type Plan } from './models';
import type { PageActions } from './pages';
import { titlePath } from './routing';
import { backdropPath, TitleArtwork } from './TitlePresentation';
import { planFilm, planPlace, planSchedule, planStatus } from './watchPlanPresentation';
import './home-feature.css';

// Compact charts, library entries and invitations can omit landscape art.
function useFeaturedFilm(film: Film, index?: number) {
  const { api } = useSession();
  const cache = useContext(MemberCache);
  const slot = index === undefined ? cache?.ticket : cache?.artwork[index];
  const path = backdropPath(film);
  const detail = useMemberFeed(path ? undefined : slot, `feature:${film.kind}:${film.id}:${path}`, async signal =>
    path ? null : api.title(film.id, film.kind, signal));
  return {film: detail.data?.id === film.id ? detail.data : film, loading: !path && detail.loading};
}

function FeatureArt({film}: {film: Film}) {
  return <div className="fx-feature-art" aria-hidden="true">
    <TitleArtwork film={film}/>
    <Poster film={film}/>
  </div>;
}

function TicketDate({plan}: {plan: Plan}) {
  const date = new Date(plan.date);
  const when = planSchedule(plan);
  const part = (format: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString('en-GB', {...format, timeZone: plan.dateOnly ? 'UTC' : undefined});
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const day = plan.dateOnly ? new Date(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()) : date;
  const relative = day.toDateString() === now.toDateString() ? 'Today'
    : day.toDateString() === tomorrow.toDateString() ? 'Tomorrow' : part({year:'numeric'});
  return <time className="fx-ticket-date" dateTime={when.dateTime} aria-label={`${when.date}, ${when.time}`}>
    <span>{part({weekday:'short'})}</span>
    <strong>{part({day:'numeric'})}</strong>
    <span>{part({month:'short'})}</span>
    <small>{relative}</small>
  </time>;
}

export function PlanTicket({plan, owner, onOpen, home = false}: {
  plan: Plan; owner: string; onOpen: () => void; home?: boolean;
}) {
  // Only scheduled plans with a selected film can be featured.
  const {film} = useFeaturedFilm(planFilm(plan)!);
  const guests = plan.people.filter(person => person.response !== 'declined');
  const names = guests.slice(0, 3).map(person => person.id === owner ? 'You' : person.firstName || person.username);
  const status = planStatus(plan);
  const Heading = home ? 'h2' : 'h3';
  return <article className="fx-night-feature fx-plan-overview fx-plan-featured" aria-label="Your next Watch Plan">
    <div className="fx-night-body">
      <FeatureArt film={film}/>
      <div className="fx-night-copy">
        <Heading>{film.title}</Heading>
        <p className="fx-night-fact"><MapPin size={16} aria-hidden="true"/>{planPlace(plan)}{!plan.dateOnly && ` · ${planSchedule(plan).time}`}</p>
        <div className="fx-night-guests">
          <div>{guests.slice(0,4).map(person => <AvatarLink key={person.id} person={person} small />)}</div>
          <span>{new Intl.ListFormat('en-GB').format(names)}{guests.length > 3 && ` +${guests.length - 3}`}</span>
        </div>
        <div className="fx-night-actions">
          <button className="fx-button" onClick={onOpen}>{home ? 'View Watch Plan' : 'View plan'}<ArrowRight size={16} aria-hidden="true"/></button>
          <span>{status.tone === 'confirmed' ? <Check size={16}/> : <Clock3 size={15}/>}{status.label}</span>
        </div>
      </div>
    </div>
    <TicketDate plan={plan}/>
  </article>;
}

// Keep each responsive picture mounted. A late load can only mark its own
// picture ready, never change the selection after another tap or swipe.
function SpotlightArt({item, index, selected, visible, show}: {
  item: Film; index: number; selected: boolean; visible: boolean; show: (film: Film) => void;
}) {
  const {film, loading} = useFeaturedFilm(item, index);
  const path = backdropPath(film);
  const [settled, setSettled] = useState('');
  const [timedOut, setTimedOut] = useState(false);
  const ready = timedOut || (!loading && (!imageUrl(path) || settled === path));
  useEffect(() => {
    if (!selected) return;
    if (ready) { show(film); return; }
    // A stalled image or metadata request must not lock out film actions.
    const fallback = window.setTimeout(() => setTimedOut(true), 5000);
    return () => window.clearTimeout(fallback);
  }, [selected, ready, film, show]);
  return <div className="fx-feature-art" aria-hidden="true" hidden={!visible}>
    {!timedOut && <TitleArtwork key={path} film={film} priority={selected ? 'high' : 'low'}
      onSettled={() => setSettled(path)}/>}
    {ready && <Poster film={film}/>}
  </div>;
}

export function FilmSpotlight({films, actions, trending, canSave}: {
  films: Film[]; actions: PageActions; trending: boolean; canSave: boolean;
}) {
  const cache = useContext(MemberCache);
  const restored = trending && films.some(item => item.id === cache?.selected?.id) ? cache?.selected : undefined;
  const [selection, select] = useState(restored?.id);
  const [shown, show] = useState(restored);
  useEffect(() => {
    if (cache && trending && shown) cache.selected = shown;
  }, [cache, trending, shown]);
  const swipe = useRef<{id: number; x: number; y: number} | null>(null);
  const canSwipe = trending && films.length > 1;
  const requested = films.find(item => item.id === selection) ?? films[0];
  const film = shown && films.some(item => item.id === shown.id) ? shown : films[0];
  // Start the two remaining pictures only after the first one is ready.
  const saveData = typeof navigator !== 'undefined' && 'connection' in navigator && object(navigator.connection).saveData === true;
  const preload = shown && !saveData;
  const saved = actions.saved(film);
  const label = trending ? 'Trending this week' : 'From your watchlist';
  return <section className="fx-night-feature fx-soon" aria-label={label}
    data-swipe={canSwipe || undefined}
    onTouchStart={event => {
      const touch = event.touches[0];
      swipe.current = canSwipe && event.touches.length === 1
        ? {id: touch.identifier, x: touch.clientX, y: touch.clientY} : null;
    }}
    onTouchMove={event => {
      const start = swipe.current;
      if (!start) return;
      const touch = event.touches[0];
      // A vertical scroll can drift sideways before the finger lifts.
      if (event.touches.length !== 1 || Math.abs(touch.clientY - start.y) > Math.max(12, Math.abs(touch.clientX - start.x))) {
        swipe.current = null;
      }
    }}
    onTouchCancel={() => { swipe.current = null; }}
    onTouchEnd={event => {
      const start = swipe.current;
      swipe.current = null;
      const end = event.changedTouches[0];
      if (!canSwipe || !start || event.touches.length || end?.identifier !== start.id) return;
      const dx = end.clientX - start.x;
      const dy = end.clientY - start.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      // Suppress the synthetic button/link tap only for a deliberate swipe.
      if (event.cancelable) event.preventDefault();
      // Advance from the last request even while its backdrop is decoding.
      const index = films.indexOf(requested);
      select(films[(index + (dx < 0 ? 1 : -1) + films.length) % films.length].id);
    }}>
    <div className="fx-night-body">
      {films.map((item, index) => (preload || item.id === film.id || item.id === requested.id) &&
        <SpotlightArt key={item.id} item={item} index={index} selected={item.id === requested.id}
          visible={item.id === film.id} show={show}/>)}
      <div className="fx-night-copy">
        <p className="fx-spotlight-source">
          {trending ? <TrendingUp size={17} aria-hidden="true"/> : <BookmarkCheck size={17} aria-hidden="true"/>}
          {label}
        </p>
        <div aria-live="polite">
          <div className="fx-spotlight-title">
            <h2><Link to={titlePath(film.id)}>{film.title}</Link></h2>
            {trending && canSave && <button type="button" className="fx-spotlight-save"
              aria-label={saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`}
              aria-pressed={saved} disabled={actions.busyIds.has(`movie:${film.id}`)}
              onClick={() => actions.save(film, !saved)}>
              {saved ? <BookmarkCheck aria-hidden="true"/> : <BookmarkPlus aria-hidden="true"/>}
            </button>}
          </div>
          <div className="fx-night-fact"><FilmMeta film={film}/></div>
          {film.overview && <p className="fx-night-synopsis">{film.overview}</p>}
        </div>
        <div className="fx-night-actions">
          <button className="fx-button" onClick={() => actions.open({type:'options',film})}><Tv size={17}/>Watch options</button>
          <button className="fx-button" onClick={() => actions.open({type:'log',film})}><Check size={17}/>Log watch</button>
        </div>
      </div>
      {films.length > 1 && <div className="fx-night-choices" role="group" aria-label={trending ? 'Feature a trending film' : 'Feature a saved film'}>
        {films.map(item => <button key={item.id} aria-label={`Feature ${item.title}`}
          aria-pressed={item.id === film.id} aria-busy={item.id === requested.id && item.id !== film.id}
          onClick={() => select(item.id)}><Poster film={item}/></button>)}
      </div>}
    </div>
  </section>;
}
