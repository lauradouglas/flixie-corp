import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowRight, BookmarkCheck, BookmarkPlus, Check, ChevronDown, ChevronUp, Clock3, MapPin, Pause, Play, TrendingUp, Tv } from 'lucide-react';
import { useSession } from './auth';
import { Score } from './PhoneBrowse';
import { PhoneSpotlight } from './PhoneSpotlight';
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
  return <Link className="fx-feature-art fx-plan-art-link" to={titlePath(film.id, film.kind)} aria-label={`View ${film.title}`}>
    <TitleArtwork film={film}/>
    <Poster film={film}/>
  </Link>;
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
        <Heading><Link to={titlePath(film.id,film.kind)}>{film.title}</Link></Heading>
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

// A late load can only mark its own picture ready, never change the selection
// after another tap or swipe.
function SpotlightArt({item, index, selected, visible, show, phone}: {
  item: Film; index: number; selected: boolean; visible: boolean; show: (film: Film) => void; phone: boolean;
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
  return <div className={phone ? 'fxp-still' : 'fx-feature-art'} aria-hidden="true" hidden={!visible}>
    {!timedOut && <TitleArtwork key={path} film={film} priority={selected ? 'high' : 'low'}
      onSettled={() => setSettled(path)}/>}
    {ready && !phone && <Poster film={film}/>}
  </div>;
}

function useSpotlightRotation(enabled: boolean, saveData: boolean, nextId: number | undefined, select: (id: number) => void) {
  const section = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(saveData);
  const [visible, setVisible] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!enabled || !section.current) return;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const preference = () => setPaused(saveData || !!motion?.matches);
    preference();
    motion?.addEventListener('change', preference);
    let inView = !window.IntersectionObserver;
    const update = () => setVisible(inView && !document.hidden);
    const observer = window.IntersectionObserver && new window.IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer?.observe(section.current);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
      motion?.removeEventListener('change', preference);
    };
  }, [enabled, saveData]);

  const rotating = enabled && visible && !paused && !pointing && !focused;
  useEffect(() => {
    if (!rotating || nextId === undefined) return;
    // Give every decoded film a full turn, including after a manual change.
    const timer = window.setInterval(() => {
      if (!document.querySelector('dialog[open]')) select(nextId);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [rotating, nextId, select]);

  return {section, paused, setPaused, rotating, setPointing, setFocused};
}

export function FilmSpotlight({films, actions, trending, canSave, phone = false}: {
  films: Film[]; actions: PageActions; trending: boolean; canSave: boolean; phone?: boolean;
}) {
  const cache = useContext(MemberCache);
  const restored = trending && films.some(item => item.id === cache?.selected?.id) ? cache?.selected : undefined;
  const [selection, select] = useState(restored?.id);
  const [shown, show] = useState(restored);
  useEffect(() => {
    if (cache && trending && shown) cache.selected = shown;
  }, [cache, trending, shown]);
  const swipe = useRef<{id: number; x: number; y: number} | null>(null);
  const carousel = trending && films.length > 1;
  const requested = films.find(item => item.id === selection) ?? films[0];
  const index = Math.max(0, films.findIndex(item => item.id === shown?.id));
  const film = shown?.id === films[index].id ? shown : films[index];
  const at = (i: number) => films[(i + films.length) % films.length];
  const step = (direction: -1 | 1) => select(at(films.indexOf(requested) + direction).id);
  const sliding = carousel && films.length > 3;
  const choices = sliding ? [at(index - 1), films[index], at(index + 1)] : films;
  // Show four phone targets at a time without preloading the entire chart.
  const firstDot = index - index % 4;
  const targets = phone ? films.slice(firstDot, firstDot + 4) : choices;
  // Only warm the neighbouring backdrops, and only after the first is ready.
  const saveData = typeof navigator !== 'undefined' && 'connection' in navigator && object(navigator.connection).saveData === true;
  const preload = shown && !saveData;
  const saved = actions.saved(film);
  const saving = actions.busyIds.has(`movie:${film.id}`);
  const ready = shown?.id === requested.id && !saving;
  const rotation = useSpotlightRotation(carousel, saveData, ready ? at(index + 1).id : undefined, select);
  const label = trending ? 'Trending this week' : 'From your watchlist';
  const artwork = films.map((item, i) => ((preload && choices.includes(item)) || item.id === film.id || item.id === requested.id) &&
    <SpotlightArt key={item.id} item={item} index={i} selected={item.id === requested.id}
      visible={item.id === film.id} show={show} phone={phone}/>);
  const playback = carousel && <button type="button" className="fx-spotlight-playback"
    aria-label={rotation.paused ? 'Play trending carousel' : 'Pause trending carousel'}
    onClick={() => rotation.setPaused(!rotation.paused)}>
    <span>{index + 1} / {films.length}</span>
    {rotation.paused ? <Play size={14} fill="currentColor" aria-hidden="true"/> : <Pause size={14} fill="currentColor" aria-hidden="true"/>}
  </button>;
  return <section ref={rotation.section} className={phone ? 'fxp-chart' : 'fx-night-feature fx-soon'} aria-label={label}
    aria-roledescription={carousel ? 'carousel' : undefined} data-swipe={carousel || undefined}
    onPointerOver={event => {
      if (carousel && event.pointerType === 'mouse' && event.target instanceof window.Element) {
        rotation.setPointing(!event.target.closest('.fx-spotlight-playback'));
      }
    }}
    onPointerLeave={() => rotation.setPointing(false)}
    onFocus={event => rotation.setFocused(event.target.matches(':focus-visible') && !event.target.closest('.fx-spotlight-playback'))}
    onBlur={() => rotation.setFocused(false)}
    onTouchStart={event => {
      if (carousel) rotation.setPointing(true);
      const touch = event.touches[0];
      swipe.current = carousel && event.touches.length === 1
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
    onTouchCancel={() => { swipe.current = null; rotation.setPointing(false); }}
    onTouchEnd={event => {
      rotation.setPointing(false);
      const start = swipe.current;
      swipe.current = null;
      const end = event.changedTouches[0];
      if (!carousel || !start || event.touches.length || end?.identifier !== start.id) return;
      const dx = end.clientX - start.x;
      const dy = end.clientY - start.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      // Suppress the synthetic button/link tap only for a deliberate swipe.
      if (event.cancelable) event.preventDefault();
      // Advance from the last request even while its backdrop is decoding.
      step(dx < 0 ? 1 : -1);
    }}>
    {phone && <div className="fxp-chart-heading"><strong>Trending</strong>{playback}</div>}
    <div className={phone ? 'fxp-slide' : 'fx-night-body'}>
      {phone ? <PhoneSpotlight weekly film={film} index={index} artwork={artwork}
        actions={actions} canSave={canSave} rotating={rotation.rotating}/> : <>
      {artwork}
      <div className="fx-night-copy">
        <div className="fx-spotlight-heading">
          <p className="fx-spotlight-source">
            {trending ? <TrendingUp size={17} aria-hidden="true"/> : <BookmarkCheck size={17} aria-hidden="true"/>}
            {label}
          </p>
          {playback}
        </div>
        <div aria-live={rotation.rotating ? 'off' : 'polite'}>
          <div className="fx-spotlight-title">
            <h2><Link to={titlePath(film.id)}>{film.title}</Link></h2>
            {trending && canSave && <button type="button" className="fx-spotlight-save"
              aria-label={saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`}
              aria-pressed={saved} disabled={saving}
              onClick={() => actions.save(film, !saved)}>
              {saved ? <BookmarkCheck aria-hidden="true"/> : <BookmarkPlus aria-hidden="true"/>}
            </button>}
          </div>
          <div className="fx-night-fact"><FilmMeta film={film}/><Score film={film}/></div>
          {film.overview && <p className="fx-night-synopsis">{film.overview}</p>}
        </div>
        <div className="fx-night-actions">
          <button className="fx-button" onClick={() => actions.open({type:'options',film})}><Tv size={17}/>Watch options</button>
          <button className="fx-button" onClick={() => actions.open({type:'log',film})}><Check size={17}/>Log watch</button>
        </div>
      </div>
      </>}
      {films.length > 1 && <div className={phone ? 'fxp-chart-controls' : 'fx-night-choices'} role="group" aria-label={trending ? 'Feature a trending film' : 'Feature a saved film'}
        onKeyDown={event => {
          if (!carousel) return;
          const previous = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
          if (!previous && event.key !== 'ArrowDown' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const arrows = event.currentTarget.querySelectorAll<HTMLButtonElement>('.fx-spotlight-arrow');
          arrows[previous ? 0 : 1].focus({preventScroll:true});
          step(previous ? -1 : 1);
        }}>
        {carousel && <button type="button" className="fx-spotlight-arrow" aria-label="Previous trending film"
          onClick={() => step(-1)}><ChevronUp size={22} aria-hidden="true"/></button>}
        <div className={phone ? 'fxp-dots' : 'fx-spotlight-posters'} data-sliding={sliding || undefined}>
          {targets.map(item => <button key={item.id} type="button" aria-label={`Feature ${item.title}`}
            aria-pressed={item.id === film.id} aria-busy={item.id === requested.id && item.id !== film.id}
            onClick={() => select(item.id)}>{phone ? <span/> : <Poster film={item} size="w154"/>}</button>)}
        </div>
        {carousel && <button type="button" className="fx-spotlight-arrow" aria-label="Next trending film"
          onClick={() => step(1)}><ChevronDown size={22} aria-hidden="true"/></button>}
      </div>}
    </div>
  </section>;
}
