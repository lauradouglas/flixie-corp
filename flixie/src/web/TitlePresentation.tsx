import { useEffect, useState } from 'react';
import type {ReactNode} from 'react';
import {ArrowRight, Bookmark, BookmarkPlus, CalendarDays, Heart, NotebookPen, Share2, Star} from 'lucide-react';
import {titlePath} from './routing';
import {localCalendarDay} from './watchPlanCreation';
import {saveSignupHref} from './signupJourney';
import { imageUrl, list, movieMeta, number, text, type Film } from './models';

/** Only real landscape artwork is used; a missing backdrop leaves the app ground. */
export function backdropPath(film: Pick<Film, 'raw'>) {
  return text(film.raw.backdropPath) || text(film.raw.backdropUrl) || text(film.raw.backdrop_path);
}
export function TitleArtwork({ film, onSettled, priority = 'high' }: {
  film: Pick<Film, 'raw'>;
  onSettled?: () => void;
  priority?: 'high' | 'low';
}) {
  const path = backdropPath(film);
  const src = imageUrl(path, 'w1280');
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return null;
  return <picture className="fx-title-artwork" aria-hidden="true">
    <source media="(max-width: 680px), (max-width: 960px) and (max-height: 500px) and (pointer: coarse)" srcSet={imageUrl(path,'w780')}/>
    <img src={src} loading="eager" fetchPriority={priority} alt="" width={1280} height={720}
      onLoad={onSettled && (event => {
        const image = event.currentTarget;
        if (image.decode) void image.decode().then(onSettled, onSettled);
        else onSettled();
      })}
      onError={() => { setFailed(true); onSettled?.(); }}/>
  </picture>;
}

/** The first HTML and hydrated guest view use the same action geometry. */
export function GuestTitleActions({film,onLogin,onSave,onShare}:{film:Film;onLogin?:()=>void;onSave?:()=>void;onShare?:()=>void}) {
  const signIn='/app/sign-in?next='+encodeURIComponent(titlePath(film.id,film.kind));
  const control=(className:string,content:ReactNode,action?:()=>void,label?:string)=>action?
    <button type="button" className={className} onClick={action} aria-label={label}>{content}</button>:
    <a className={className} href={className.includes('fx-title-watchlist')?saveSignupHref(film,titlePath(film.id,film.kind)):signIn} aria-label={label}>{content}</a>;
  return <div className="fx-detail-actions fx-guest-title-actions">
    {control('fx-button fx-title-watchlist fx-primary fx-title-primary',<><BookmarkPlus size={18} aria-hidden="true"/><span>Save to my watchlist</span></>,onSave,`Save ${film.title} to watchlist`)}
    <p className="fx-save-benefit">Save now. Find it when you’re choosing — on your phone or in your browser.</p>
    <div className="fx-title-secondary-actions">
      {control('fx-button fx-title-secondary fx-title-rate',<><Star size={18} aria-hidden="true"/>{film.kind==='movie'?'Rate & review':'Rate'}</>,onLogin)}
      {control('fx-button fx-title-favourite fx-title-secondary',<><Heart size={18} aria-hidden="true"/><span>Favourite</span></>,onLogin,`Add ${film.title} to favourites`)}
      <button type="button" className="fx-button fx-title-secondary fx-title-share" aria-label={`Share ${film.title}`} disabled={!onShare} onClick={onShare}><Share2 size={18} aria-hidden="true"/>Share</button>
    </div>
  </div>;
}
/** Guests can follow the same sign-in/save links before the app has loaded. */
export function MobileGuestActions({film, onRate, onSave, onShare, onLogin}: {
  film: Film;
  onRate?: () => void;
  onSave?: () => void;
  onShare?: () => void;
  onLogin?: () => void;
}) {
  const movie = film.kind === 'movie';
  const path = titlePath(film.id, film.kind);
  const signIn = '/app/sign-in?next=' + encodeURIComponent(path);
  const control = (className: string, content: ReactNode, action?: () => void, label?: string, href = signIn) =>
    action ? <button type="button" className={className} aria-label={label} onClick={action}>{content}</button>
      : <a className={className} aria-label={label} href={href}>{content}</a>;
  const share = <button type="button" className="fx-button fx-title-share" aria-label={`Share ${film.title}`}
    disabled={!onShare} onClick={onShare}><Share2 size={21} aria-hidden="true"/>Share</button>;
  return <div className={`fx-film-controls fx-guest-controls${onRate ? '' : ' fx-film-initial'}`}>
    <div className="fx-film-pair" role="group" aria-label={movie ? 'Film actions' : 'Show actions'}>
      {control('fx-button fx-primary fx-title-rate', movie
        ? <><NotebookPen size={21} aria-hidden="true"/>Rate &amp; log</>
        : <><Star size={21} fill="currentColor" aria-hidden="true"/>Rate show</>, onRate)}
      {control('fx-button fx-title-watchlist', <><Bookmark size={20} aria-hidden="true"/>{movie ? 'Save for later' : 'Watchlist'}</>,
        onSave, `Save ${film.title} to watchlist`, saveSignupHref(film, path))}
      {movie && share}
    </div>
    {!movie && <div className="fx-film-more">
      {control('fx-button fx-title-favourite', <><Heart size={22} aria-hidden="true"/>Favourite</>, onLogin, `Add ${film.title} to favourites`)}
      {share}
    </div>}
  </div>;
}

export function TitleAppLink({href='/download'}:{href?:string}) {
  return <a className="fx-text-button fx-open-app" href={href}>Open in the Flixie app<ArrowRight size={15}/></a>;
}

const releaseFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

// The static catalogue doesn't know when the page will be opened. Only the
// live view adds relative release labels and this year's full movie dates.
export function phoneTitleFacts(film: Film, today?: string) {
  const { raw, releaseDate, runtime } = film;
  const status = text(raw.status).trim().toLowerCase();
  const year = releaseDate.match(/^\d{4}/)?.[0] ?? '';
  const day = releaseDate.slice(0, 10);
  const date = new Date(day);
  const valid = !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
  const unreleased = ['rumored', 'planned', 'in production', 'post production', 'pilot'].includes(status);
  const upcoming = today && (valid ? day > today : !year && unreleased);
  const expected = upcoming ? (valid ? 'Expected ' + releaseFormat.format(date) : 'Release date to be announced') : '';
  let when = upcoming ? '' : year;
  let length = '';
  if (film.kind === 'show') {
    const end = text(raw.lastAirDate ?? raw.last_air_date).match(/^\d{4}/)?.[0];
    if (when && ['returning series', 'in production', 'planned'].includes(status)) when += '–present';
    else if (when && end && end > year) when += '–' + end;
    const count = number(raw.numberOfSeasons ?? raw.number_of_seasons) ?? list(raw.seasons).length;
    if (Number.isInteger(count) && count > 0) length = count + (count === 1 ? ' season' : ' seasons');
  } else {
    if (valid && when && year === today?.slice(0, 4)) when = releaseFormat.format(date);
    if (runtime && runtime > 0) {
      const hours = Math.floor(runtime / 60), minutes = runtime % 60;
      length = [hours && hours + 'h', minutes && minutes + 'm'].filter(Boolean).join(' ');
    }
  }
  return { expected, line: [when, length].filter(Boolean).join(' · ') };
}

export function TitleMetadata({ film, live = false }: { film: Film; live?: boolean }) {
  const desktop = movieMeta({ ...film, genres: [] });
  const { expected, line } = phoneTitleFacts(film, live ? localCalendarDay() : undefined);
  return <div className="fx-title-metadata">
    {expected && <div className="fx-title-release"><CalendarDays size={22} aria-hidden="true"/><div>Not released yet<span>{expected}</span></div></div>}
    <p className="fx-muted">{desktop === line ? line : <>
      <span className="fx-title-desktop-label">{desktop}</span>
      <span className="fx-title-mobile-label">{line}</span>
    </>}</p>
    {film.genres.length > 0 && <p className="fx-title-genres" aria-label="Genres">{film.genres.map(genre => <span key={genre}>{genre}</span>)}</p>}
  </div>;
}
