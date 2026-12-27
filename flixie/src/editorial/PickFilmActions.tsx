import { publishedPickHref } from './guideLinks';
import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BookmarkCheck, BookmarkPlus, Star } from 'lucide-react';
import { AuthProvider, useSession } from '../web/auth';
import AuthForm from '../web/AuthForm';
import { PendingSaveNotice, usePendingSave, useSignupJourney } from '../web/SignupContinuation';
import { pendingFilm, saveSignupHref, signupEntry, signupJourney } from '../web/signupJourney';
import { Sheet } from '../web/components';
import type { FlixiePick } from './flixiePicks';
import { PickWatchDetails } from './PickWatchDetails';
import type { PickReaderDetails } from '../web/api';
import { useLoad, errorMessage } from '../web/hooks';
import { film as makeFilm, mediaKey, type Film } from '../web/models';
import {
  pickPosterUrl,
  pickMediaId,
  pickMediaKind,
  type PickFilm,
} from './flixiePicks';

type Request = { film: Film; type: 'save' | 'rate'; owner: string | null };
type ProviderProps = { children: ReactNode; slug?: string; onRated?: () => void };
type Controls = {
  details: PickReaderDetails | undefined;
  collection: (pick: FlixiePick) => void;
  request: (film: PickFilm, type: Request['type'], returnTo:string) => void;
  saved: (key: string) => boolean;
  canSave: boolean;
  canRate: boolean;
  busy: Set<string>;
};
const PickActions = createContext<Controls | null>(null);
const WatchLog = lazy(() =>
  import('../web/WatchLog').then((module) => ({ default: module.WatchLog }))
);
const asFilm = (film: PickFilm) =>
  makeFilm(
    {
      id: pickMediaId(film),
      title: film.title,
      posterPath: pickPosterUrl(
        film,
        typeof window === 'undefined'
          ? 'https://www.flixie.co.uk'
          : window.location.origin
      ),
    },
    pickMediaKind(film)
  );
const ArticleCollectionDialog = lazy(() => import('./ArticleCollectionDialog').then(module => ({ default: module.ArticleCollectionDialog })));
const ShowRating = lazy(() => import('../web/ShowRating'));

/** Reading stays server-rendered and public; account state starts after mount. */
export function PickActionsProvider({ children, slug, onRated }: ProviderProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? (
    <AuthProvider>
      <ConnectedPickActions slug={slug} onRated={onRated} hasFilmActions={Boolean(slug)}>{children}</ConnectedPickActions>
    </AuthProvider>
  ) : (
    children
  );
}

export function ConnectedPickActions({ children, slug, onRated, hasFilmActions = true }: ProviderProps & {hasFilmActions?: boolean}) {
  const { user, identity, loading, api } = useSession();
  const [request, setRequest] = useState<Request | null>(null);
  const [notice, setNotice] = useState('');
  const [collection, setCollection] = useState<FlixiePick | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const lock = useRef(new Set<string>());
  const owner = user ? `${identity?.uid ?? user.externalId}:${user.id}` : null;
  const current = useRef(owner);
  current.current = owner;
  const { pending } = useSignupJourney();
  const needsLibrary = hasFilmActions || Boolean(pending);
  const library = useLoad(`pick-library:${owner}:${needsLibrary}`, signal =>
    user && needsLibrary
      ? api.watchlistMembership(user.externalId, user.id, signal)
      : Promise.resolve(new Set<string>())
  );
  function addSaved(films: Film[]) {
    library.updateData(items => {
      const next = new Set(items);
      for (const film of films) next.add(mediaKey(film));
      return next;
    });
  }
  usePendingSave(library, (film, alreadySaved) => {
    if (!alreadySaved) addSaved([film]);
    setRequest(previous => previous?.type==='save'?null:previous);
    setNotice(`${film.title} ${alreadySaved?'is already in':'saved to'} Watchlist`);
  });
  const personal = useLoad<PickReaderDetails>(`pick-details:${owner}:${slug ?? ''}`, signal =>
    user && slug ? api.pickReaderDetails(user.externalId, slug, signal) : Promise.resolve({ ratings: {}, watches: {} })
  );
  function refreshAfterRating() {
    library.retry();
    personal.retry();
    onRated?.();
  }
  const saved = (key: string) => library.data?.has(key) ?? false;
  const canRate = !loading;
  const canSave = canRate && (!user || (!library.loading && !library.error));
  useEffect(() => {
    setNotice('');
    setBusy(new Set());
    setRequest((previous) =>
      previous?.owner === null || previous?.owner === owner ? previous : null
    );
  }, [owner]);

  async function save(film: Film, enabled: boolean) {
    if (!user || !owner) return;
    const continuing=signupJourney().getSnapshot().pending;
    if(continuing?.phase==='saving' && mediaKey(continuing.film)===mediaKey(film))return;
    const actor = owner,
      key = `${actor}:${mediaKey(film)}`;
    if (lock.current.has(key)) return;
    lock.current.add(key);
    setBusy((previous) => new Set(previous).add(mediaKey(film)));
    try {
      await api.save(user.id, film, enabled);
      if (current.current !== actor) return;
      if (enabled) addSaved([film]);
      else library.updateData(items => {
        const next = new Set(items);
        next.delete(mediaKey(film));
        return next;
      });
      if (enabled && !saved(mediaKey(film))) signupJourney().recordSave(actor, film);
      setNotice(
        enabled
          ? `${film.title} saved to Watchlist`
          : `${film.title} removed from Watchlist`
      );
    } catch (error) {
      if (current.current === actor) setNotice(errorMessage(error));
    } finally {
      lock.current.delete(key);
      if (current.current === actor)
        setBusy((previous) => {
          const next = new Set(previous);
          next.delete(mediaKey(film));
          return next;
        });
    }
  }
  // Complete only the explicit guest intent after authentication, preserving
  // the article and its scroll position. Owner changes discard private drafts.
  useEffect(() => {
    if (!user || !owner || request?.owner !== null) return;
    if (request.type === 'save') {
      setRequest(null);
      // The durable continuation owns saving this film.
    } else setRequest({ ...request, owner });
  }, [owner, request]);

  function open(film: PickFilm, type: Request['type'], returnTo:string) {
    if (type === 'save' ? !canSave : !canRate) return;
    const value = asFilm(film);
    setNotice('');
    if (!user) {
      if (type==='save') signupJourney().select(value,signupEntry(window.location.pathname),returnTo);
      setRequest({ film: value, type, owner: null });
    }
    else if (type === 'save') void save(value, !saved(mediaKey(value)));
    else setRequest({ film: value, type, owner });
  }
  const active = request?.owner === owner ? request : null;
  return (
    <PickActions.Provider value={{ request: open, saved, canSave, canRate, collection: setCollection, busy:pending?.phase==='saving'?new Set([...busy,mediaKey(pending.film)]):busy, details: personal.data }}>
      {user && library.error && (
        <p className="fx-pick-action-error" role="alert">
          Your Watchlist couldn’t be loaded.{' '}
          <button className="fx-text-button" onClick={library.retry}>
            Try again
          </button>
        </p>
      )}
      {user && personal.error && (
        <p className="fx-pick-action-error" role="alert">
          Your ratings and diary entries couldn’t be loaded.{' '}
          <button className="fx-text-button" onClick={personal.retry}>Try again</button>
        </p>
      )}
      <PendingSaveNotice hidden={Boolean(request)||Boolean(user&&pending?.phase==='ready'&&!pending.requiresConfirmation&&!library.error)} libraryError={library.error} retryLibrary={library.retry} onContinue={()=>{
        const selected=signupJourney().getSnapshot().pending;
        if(selected&&!user)setRequest({film:pendingFilm(selected),type:'save',owner:null});
      }}/>
      {children}
      {collection && <Suspense fallback={<p role="status">Opening your choices…</p>}><ArticleCollectionDialog key={collection.slug} slug={collection.slug} title={collection.title}
        films={collection.films.filter(f => pickMediaId(f) > 0).map(asFilm)} library={library.data ?? new Set<string>()}
        personal={personal.data} ready={canSave && !personal.loading && !personal.error && Boolean(personal.data)}
        onClose={() => setCollection(null)} onSaved={(saved, logged) => {
          if (owner) {
            for (const item of saved) {
              if (!library.data?.has(mediaKey(item))) signupJourney().recordSave(owner, item);
            }
          }
          if (logged) { library.retry(); personal.retry(); }
          else if (saved.length) addSaved(saved);
        }}/></Suspense>}
      {request?.owner === null && !user && (
        <Sheet
          title={
            request.type === 'save'
              ? `Save ${request.film.title} for later`
              : `Rate & review ${request.film.title}`
          }
          onClose={() => setRequest(null)}
        >
          <AuthForm
            initialJoin={request.type==='save'}
            onComplete={() => {
              /* Session promotion above retains the intent. */
            }}
          />
        </Sheet>
      )}
      {user && active?.type === 'rate' && (
        <Suspense
          fallback={<p role="status">Opening the rating and review form…</p>}
        >
          {active.film.kind === 'show' ? (
            <ShowRating
              key={`${owner}:show:${active.film.id}`}
              film={active.film}
              withReview
              onClose={() => setRequest(null)}
              onSaved={() => {
                setRequest(null);
                refreshAfterRating();
                setNotice('Your changes have been saved');
              }}
            />
          ) : personal.loading ? (
            <p role="status">Loading your rating…</p>
          ) : (
            <WatchLog
              key={`${owner}:${active.film.id}`}
              film={active.film}
              initialRating={personal.data?.ratings[mediaKey(active.film)]}
              onClose={() => setRequest(null)}
              onSaved={(review) => {
                setRequest(null);
                refreshAfterRating();
                setNotice(
                  review
                    ? 'Your watch and review have been saved'
                    : 'Your watch has been saved'
                );
              }}
            />
          )}
        </Suspense>
      )}
      {notice && (
        <div className="fx-toast" role="status" aria-live="polite">
          {notice}
        </div>
      )}
    </PickActions.Provider>
  );
}

export function PickFilmActions({
  film,
  returnTo,
  reminder,
}: {
  film: PickFilm;
  reminder?: ReactNode;
  returnTo: string;
}) {
  const controls = useContext(PickActions);
  const key = mediaKey({kind: pickMediaKind(film), id: pickMediaId(film)});
  const saved = controls?.saved(key) ?? false;
  const score = controls?.details?.ratings[key];
  const watch = controls?.details?.watches[key];
  const signIn = '/app/sign-in?next=' + encodeURIComponent(returnTo);
  const content = (type: Request['type']) =>
    type === 'save' ? (
      <>
        {saved ? (
          <BookmarkCheck size={18} aria-hidden="true" />
        ) : (
          <BookmarkPlus size={18} aria-hidden="true" />
        )}
        {saved ? 'In Watchlist' : reminder ? 'Watchlist' : 'Save film'}
      </>
    ) : (
      score != null ? <>
        <span className="fx-pick-score-star"><Star size={16} fill="currentColor" aria-hidden="true" /></span>
        <span>Your rating</span>{' '}<strong>{score}<small>/10</small></strong>
      </> : <><Star size={18} aria-hidden="true" />Rate &amp; review</>
    );
  return (
    <>
    <div className="fx-pick-film-actions">
      {(['save', 'rate'] as const).map((type) =>
        controls ? (
          <button
            key={type}
            type="button"
            className={type === 'rate' && score != null ? "fx-button fx-pick-rated" : "fx-button"}
            disabled={
              type === 'save' ? !controls.canSave || controls.busy.has(key) : !controls.canRate
            }
            aria-pressed={type === 'save' ? saved : undefined}
            aria-label={
              type === 'save'
                ? `${saved ? 'Remove' : 'Save'} ${film.title} ${saved ? 'from' : 'to'} Watchlist`
                : score != null ? `Your rating: ${score} out of 10. Rate and review ${film.title}` : `Rate and review ${film.title}`
            }
            onClick={() => controls.request(film, type, returnTo)}
          >
            {content(type)}
          </button>
        ) : (
          <a key={type} className="fx-button" href={type==='save'?saveSignupHref({id:pickMediaId(film),kind:pickMediaKind(film)},returnTo):signIn}>
            {content(type)}
          </a>
        )
      )}
      {reminder}
    </div>
    {watch && <PickWatchDetails watch={watch} />}
    </>
  );
}

export function PickCollectionEntry({ pick, compact = false }: { pick: FlixiePick; compact?:boolean }) {
  const controls = useContext(PickActions);
  if (!pick.films.some(f => pickMediaId(f) > 0)) return null;
  return <aside className={compact ? "fx-pick-compact-save" : "fx-pick-save-benefit"}>
    {!compact && <><h2>Make these picks your own.</h2>
    <p>Choose all or just a few for your Watchlist. Seen a film already? Log it with an optional rating. Your choices stay with you through signup.</p></>}
    {controls ? <button type="button" className="fx-button fx-primary" disabled={!controls.canRate} onClick={() => controls.collection(pick)}>Choose titles from this post</button> :
      <a className="fx-button fx-primary" href={`/app/join?next=${encodeURIComponent(publishedPickHref(pick))}`}>Sign up to keep your picks</a>}
  </aside>;
}
