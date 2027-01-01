import {useEffect, useRef, useState} from 'react';
import {ArrowRight, Bookmark, BookmarkPlus, CircleCheck, Download, Search} from 'lucide-react';
import {downloadDestination} from '../download';
import {websiteAnalytics} from '../websiteAnalytics';
import WordmarkArtwork from '../components/WordmarkArtwork';
import {relatedTitles} from '../relatedTitles';
import {useSession} from './auth';
import {Poster, Sheet} from './components';
import {useLoad} from './hooks';
import {film as makeFilm, mediaKey, type Film} from './models';
import {discoveryYear} from './publicDiscovery';
import {navigate} from './routing';
import './first-save.css';

export default function FirstSaveScreen({film, saved, onClose, onSaved}: {
  film: Film;
  saved: (film: Film) => boolean;
  onClose: () => void;
  onSaved: (film: Film) => void;
}) {
  const {api, user} = useSession();
  const [saving, setSaving] = useState<number>();
  const [failed, setFailed] = useState<number>();
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  // A resumed guest save carries only a title reference. Recover genres from
  // the same lazy catalogue used by title pages, without another API request.
  const catalogue = useLoad(mediaKey(film), async () => {
    const {cards} = await import('../catalogCards');
    const movies = cards.filter(card => card.kind === 'movie');
    const source = movies.find(card => card.id === film.id) ?? film;
    const picks = relatedTitles(source, movies).map(card => makeFilm(card));
    return {picks, genres: source.genres};
  });
  const picks = catalogue.data?.picks.filter(item => !saved(item)).slice(0, 3) ?? [];
  const related = picks.every(item => item.genres.some(genre => catalogue.data?.genres.includes(genre)));

  const exposure = useRef<'waiting' | 'shown' | 'finished'>('waiting');
  useEffect(() => {
    if (picks.length && exposure.current === 'waiting') {
      exposure.current = 'shown';
      websiteAnalytics().capture('website_first_save_suggestions_shown');
    }
  }, [picks.length]);

  function dismiss() {
    if (exposure.current === 'shown') {
      exposure.current = 'finished';
      websiteAnalytics().capture('website_first_save_suggestions_skipped');
    }
    onClose();
  }
  useEffect(() => {
    window.addEventListener('popstate', dismiss);
    return () => window.removeEventListener('popstate', dismiss);
  });

  async function add(item: Film) {
    if (!user || saving || saved(item)) return;
    setSaving(item.id);
    setFailed(undefined);
    try {
      await api.save(user.id, item, true);
    } catch {
      if (active.current) {
        setSaving(undefined);
        setFailed(item.id);
      }
      return;
    }
    if (active.current) {
      exposure.current = 'finished';
      websiteAnalytics().capture('website_suggested_film_saved');
      onSaved(item);
    }
  }

  const {userAgent, platform, maxTouchPoints} = window.navigator;
  const appUrl = downloadDestination(userAgent, platform, maxTouchPoints) ?? '/download';
  const watchlist = () => navigate('/app/watchlist');
  return <Sheet title="Saved to your watchlist" presentation="modal" mobileFullScreen className="fx-first-save"
    onClose={dismiss} dismissible={!saving} headerArtwork={<>
      <WordmarkArtwork alt="Flixie"/>
      <button className="fx-text-button" disabled={!!saving} onClick={watchlist}>
        <Bookmark size={18} aria-hidden="true"/> Watchlist (1)
      </button>
    </>}>
    <div className="fx-watch-content">
      <div className="fx-first-confirmation">
        <Poster film={film}/>
        <div>
          <strong><CircleCheck size={18} aria-hidden="true"/> Saved to your watchlist</strong>
          <h3>{film.title}</h3>
          <p>It’s ready on the web and in the Flixie app.</p>
          <a className="fx-button fx-soft" href={saving ? undefined : appUrl} aria-disabled={!!saving}>
            <Download size={18} aria-hidden="true"/> Get the app
          </a>
        </div>
      </div>
      {catalogue.loading ? <p role="status">Finding more films…</p> : catalogue.error ?
        <button className="fx-text-button" onClick={catalogue.retry}>Couldn’t load suggestions. Try again</button> :
        picks.length > 0 && <>
          <h3>Save another film?</h3>
          <p>{related ? `A few picks based on ${film.title}.` : 'More films to explore on Flixie.'}</p>
          <ul>
            {picks.map(item => <li key={item.id}>
              <Poster film={item}/>
              <div>
                <strong>{item.title}</strong>
                <p>{[discoveryYear(item.releaseDate), ...item.genres.slice(0, 2)].filter(Boolean).join(' · ')}</p>
                {failed === item.id && <p role="alert">Couldn’t save. Try again.</p>}
              </div>
              <button className="fx-button" disabled={!!saving} aria-label={`Save ${item.title} to watchlist`}
                onClick={() => void add(item)}>
                <BookmarkPlus size={16} aria-hidden="true"/>{saving === item.id ? 'Saving…' : 'Save'}
              </button>
            </li>)}
          </ul>
        </>}
      <button className="fx-button fx-primary" disabled={!!saving} onClick={watchlist}>
        View my watchlist <ArrowRight size={18} aria-hidden="true"/>
      </button>
      <button className="fx-text-button" disabled={!!saving} onClick={() => navigate('/app/search')}>
        <Search size={18} aria-hidden="true"/> Find something else
      </button>
    </div>
  </Sheet>;
}
