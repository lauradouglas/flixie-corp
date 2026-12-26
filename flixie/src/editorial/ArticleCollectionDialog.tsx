import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import AuthForm from '../web/AuthForm';
import { useSession } from '../web/auth';
import { Poster, Sheet } from '../web/components';
import { errorMessage } from '../web/hooks';
import { signupJourney } from '../web/signupJourney';
import { titlePath } from '../web/routing';
import { mediaKey, type Film } from '../web/models';
import type { PickReaderDetails } from '../web/api';
import '../web/watch-log.css';
import { ArticleSelection } from './articleSelection';

export function ArticleCollectionDialog({ slug, title, films, library, personal, ready, onClose, onSaved }: {
  slug: string; title: string; films: Film[]; library: ReadonlySet<string>; personal?: PickReaderDetails;
  ready: boolean; onClose: () => void; onSaved: (saved: Film[], logged: boolean) => void;
}) {
  const { user, identity, loading, api } = useSession();
  const owner = user ? `${identity?.uid ?? user.externalId}:${user.id}` : null;
  const [selection] = useState(() => new ArticleSelection(films, slug));
  const draft = useSyncExternalStore(selection.subscribe, selection.getSnapshot, selection.getSnapshot);
  const [stage, setStage] = useState<'choose' | 'auth'>('choose');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [replacePrevious, setReplacePrevious] = useState(() => Boolean(signupJourney().getSnapshot().pending));
  const current = useRef(owner), active = useRef(true), submitting = useRef(false);
  current.current = owner;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { selection.alignOwner(owner); setError(''); setStage('choose'); }, [owner, selection]);
  useEffect(() => {
    const timer = setTimeout(() => { if (!submitting.current) { selection.expire(); setError('Your selection expired. Choose the films again.'); } }, Math.max(0, draft.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [draft.expiresAt, selection]);
  const chosen = draft.rows.filter(row => row.choice !== 'skip');
  const remaining = chosen.filter(row => !row.done);
  const done = chosen.filter(row => row.done);
  const complete = chosen.length > 0 && remaining.length === 0;
  const movieWatches = personal?.watches ?? {};
  async function save() {
    if (!user) { signupJourney().entry('picks_article'); setStage('auth'); return; }
    if (submitting.current || !ready || loading || !remaining.length) return;
    submitting.current = true;
    const actor = owner;
    setBusy(true); setError('');
    try {
      await selection.save({ api, uid: identity?.uid ?? user.externalId, owner: user.id,
        isCurrent: () => active.current && current.current === actor,
        saved: library, watched: new Set(Object.keys(movieWatches)) });
    } catch (failure) {
      if (active.current && current.current === actor) setError(errorMessage(failure));
    } finally {
      submitting.current = false;
      if (active.current) {
        if (current.current === actor) {
          // A later failure does not undo earlier confirmed saves in this batch.
          const completed = new Set(selection.getSnapshot().rows.filter(row => row.done).map(row => row.key));
          const added = new Set(remaining.filter(row => row.choice === 'watchlist' && completed.has(row.key)).map(row => row.key));
          if (actor && remaining.some(row => row.choice === 'watched' && completed.has(row.key) && !Object.hasOwn(movieWatches, row.key)))
            signupJourney().recordLog(actor);
          onSaved(films.filter(film => added.has(mediaKey(film))), remaining.some(row => row.choice === 'watched'));
        }
        setBusy(false);
      }
    }
  }
  if (draft.owner && draft.owner !== owner) return <Sheet title="Account changed" onClose={onClose} presentation="modal">
    <p>Choose the films again for your current account.</p>
  </Sheet>;
  return <Sheet title={stage === 'auth' ? 'Create your account' : complete ? 'Your films are ready' : 'Choose what to keep'}
    presentation="modal" mobileFullScreen wide dismissible={!busy} onClose={onClose} className="fx-article-collection">
    {replacePrevious ? <div className="fx-article-selection-body"><p>You have a film selected from an earlier visit. Choose which selection to continue.</p>
      <button type="button" className="fx-button fx-primary" onClick={() => { signupJourney().clear(); setReplacePrevious(false); }}>Use films from this post instead</button>
      <button type="button" className="fx-text-button" onClick={onClose}>Keep my earlier selection</button></div> : <>
      {stage === 'auth' && !user ? <div className="fx-article-selection-body">
        <p className="fx-muted">{title}</p><p><strong>{chosen.length} {chosen.length === 1 ? 'title' : 'titles'} selected.</strong> Your choices stay here when you sign up or sign in. You’ll review and save them next.</p>
        <div className="fx-article-auth-selection" role="region" aria-label="Your selected titles" tabIndex={0}>{chosen.map(row => {
          const film = films.find(f => mediaKey(f) === row.key)!;
          return <div key={row.key}><Poster film={film}/><span><strong>{film.title}</strong><small>{row.choice === 'watched' ? `Watched${row.rating ? ` · ${row.rating}/10` : ' · no rating'}` : 'Watchlist'}</small></span></div>;
        })}</div>
        <AuthForm initialJoin onComplete={() => setStage('choose')}/>
        <button type="button" className="fx-text-button" onClick={() => setStage('choose')}>Back to my choices</button>
      </div> : <>
        <div className="fx-article-selection-body">
          <p className="fx-muted">{title}</p><p>Save titles for later, or log films you’ve already watched. Ratings are optional and watch dates will be left unknown.</p>
          {user && <p className="fx-muted">Saving to @{user.username}. Existing Watchlist items and diary entries will be kept.</p>}
          <div className="fx-article-selection-tools"><strong aria-live="polite">{chosen.length} of {films.length} selected</strong>
            <button type="button" className="fx-text-button" disabled={busy} onClick={() => selection.selectAll()}>Select all</button>
            <button type="button" className="fx-text-button" disabled={busy} onClick={() => selection.clear()}>Clear selections</button></div>
          <div className="fx-article-selection-list">{films.map(film => {
            const key = mediaKey(film), row = draft.rows.find(r => r.key === key)!;
            const watched = Boolean(movieWatches[key]);
            const locked = busy || row.done || row.attempted;
            return <section className="fx-article-selection-row" key={key} aria-label={film.title}>
              <Poster film={film}/><div><h3>{film.title}</h3><p className="fx-small fx-muted">{film.kind === 'show' ? 'TV show' : 'Film'}</p>
                {row.done ? <p className="fx-article-selection-saved"><Check size={17} aria-hidden="true"/>{row.choice === 'watched' ? 'In your diary' : 'In your Watchlist'}</p> : <>
                  <div className="fx-article-selection-choices" role="group" aria-label={`Choose for ${film.title}`}>
                    <button type="button" className="fx-button" aria-pressed={row.choice === 'watchlist'} disabled={locked} onClick={() => selection.choose(key, row.choice === 'watchlist' ? 'skip' : 'watchlist')}>Watchlist</button>
                    {film.kind === 'movie' && <button type="button" className="fx-button" aria-pressed={row.choice === 'watched'} disabled={locked} onClick={() => selection.choose(key, row.choice === 'watched' ? 'skip' : 'watched')}>I’ve watched</button>}
                  </div>
                  {film.kind === 'show' && <a className="fx-text-button" href={titlePath(film.id, 'show')}>Track watched episodes</a>}
                  {row.choice === 'watched' && (watched ? <p className="fx-small fx-muted">Already in your diary. Your existing watch and rating will be kept.</p> :
                    <label className="fx-article-selection-rating">Rating (optional)<select aria-label={`Rating for ${film.title}`} value={row.rating ?? ''} disabled={locked}
                      onChange={event => selection.choose(key, 'watched', event.target.value ? Number(event.target.value) : null)}>
                      <option value="">No rating</option>{Array.from({length:10}, (_,i) => <option key={i+1} value={i+1}>{i+1} / 10</option>)}</select></label>)}
                  {row.attempted && !busy && <p className="fx-small fx-muted">This save is unconfirmed. Retry keeps the same details.</p>}
                </>}
              </div>
            </section>;
          })}</div>
        </div>
        <footer className="fx-article-selection-footer">
          {error && <p role="alert">{done.length > 0 ? `${done.length} saved. ` : ''}{error} Retry saves only the remaining choices.</p>}
          {complete ? <><p role="status">{done.length} {done.length === 1 ? 'title is' : 'titles are'} now in your Watchlist or diary.</p><button type="button" className="fx-button fx-primary" onClick={onClose}>Back to the article</button></> :
            <button type="button" className="fx-button fx-primary" disabled={busy || !remaining.length || loading || Boolean(user && !ready)} onClick={() => void save()}>
              {busy ? 'Saving your choices…' : user ? `Save ${remaining.length} ${remaining.length === 1 ? 'choice' : 'choices'}` : 'Continue to signup'} <ArrowRight size={18} aria-hidden="true"/>
            </button>}
          {user && !ready && !complete && <p className="fx-small fx-muted">Checking your Watchlist and diary before saving…</p>}
        </footer>
      </>}
    </>}
  </Sheet>;
}
