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
import { Sheet } from '../web/components';
import { useLoad, errorMessage } from '../web/hooks';
import { film as makeFilm, type Film } from '../web/models';
import {
  pickPosterUrl,
  pickMediaId,
  pickMediaKind,
  type PickFilm,
} from './flixiePicks';

type Request = { film: Film; type: 'save' | 'rate'; owner: string | null };
type Controls = {
  request: (film: PickFilm, type: Request['type']) => void;
  saved: (film: Film) => boolean;
  ready: boolean;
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
const mediaKey = (film: Film) => `${film.kind}:${film.id}`;
const ShowRating = lazy(() => import('../web/ShowRating'));

/** Reading stays server-rendered and public; account state starts after mount. */
export function PickActionsProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? (
    <AuthProvider>
      <ConnectedPickActions>{children}</ConnectedPickActions>
    </AuthProvider>
  ) : (
    children
  );
}

export function ConnectedPickActions({ children }: { children: ReactNode }) {
  const { user, identity, loading, api } = useSession();
  const [revision, setRevision] = useState(0);
  const [request, setRequest] = useState<Request | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const lock = useRef(new Set<string>());
  const owner = user ? `${identity?.uid ?? user.externalId}:${user.id}` : null;
  const current = useRef(owner);
  current.current = owner;
  const library = useLoad(`pick-library:${owner}:${revision}`, () =>
    user ? api.watchlist(user.id) : Promise.resolve([])
  );
  const saved = (value: Film) =>
    (library.data ?? []).some(
      (film) => film.kind === value.kind && film.id === value.id
    );
  const ready = !loading && (!user || (!library.loading && !library.error));
  const refresh = () => setRevision((value) => value + 1);
  useEffect(() => {
    setNotice('');
    setBusy(new Set());
    setRequest((previous) =>
      previous?.owner === null || previous?.owner === owner ? previous : null
    );
  }, [owner]);

  async function save(film: Film, enabled: boolean) {
    if (!user || !owner) return;
    const actor = owner,
      key = `${actor}:${mediaKey(film)}`;
    if (lock.current.has(key)) return;
    lock.current.add(key);
    setBusy((previous) => new Set(previous).add(mediaKey(film)));
    try {
      await api.save(user.id, film, enabled);
      if (current.current !== actor) return;
      refresh();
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
      void save(request.film, true);
    } else setRequest({ ...request, owner });
  }, [owner, request]);

  function open(film: PickFilm, type: Request['type']) {
    if (!ready) return;
    const value = asFilm(film);
    setNotice('');
    if (!user) setRequest({ film: value, type, owner: null });
    else if (type === 'save') void save(value, !saved(value));
    else setRequest({ film: value, type, owner });
  }
  const active = request?.owner === owner ? request : null;
  return (
    <PickActions.Provider value={{ request: open, saved, ready, busy }}>
      {user && library.error && (
        <p className="fx-pick-action-error" role="alert">
          Your Watchlist couldn’t be loaded.{' '}
          <button className="fx-text-button" onClick={library.retry}>
            Try again
          </button>
        </p>
      )}
      {children}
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
                refresh();
                setNotice('Your changes have been saved');
              }}
            />
          ) : (
            <WatchLog
              key={`${owner}:${active.film.id}`}
              film={active.film}
              onClose={() => setRequest(null)}
              onSaved={(review) => {
                setRequest(null);
                refresh();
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
}: {
  film: PickFilm;
  returnTo: string;
}) {
  const controls = useContext(PickActions);
  const saved = controls?.saved(asFilm(film)) ?? false;
  const signIn = '/app/sign-in?next=' + encodeURIComponent(returnTo);
  const content = (type: Request['type']) =>
    type === 'save' ? (
      <>
        {saved ? (
          <BookmarkCheck size={18} aria-hidden="true" />
        ) : (
          <BookmarkPlus size={18} aria-hidden="true" />
        )}
        {saved ? 'In Watchlist' : 'Watchlist'}
      </>
    ) : (
      <>
        <Star size={18} aria-hidden="true" />
        Rate &amp; review
      </>
    );
  return (
    <div className="fx-pick-film-actions">
      {(['save', 'rate'] as const).map((type) =>
        controls ? (
          <button
            key={type}
            type="button"
            className="fx-button"
            disabled={
              !controls.ready || controls.busy.has(mediaKey(asFilm(film)))
            }
            aria-pressed={type === 'save' ? saved : undefined}
            aria-label={
              type === 'save'
                ? `${saved ? 'Remove' : 'Save'} ${film.title} ${saved ? 'from' : 'to'} Watchlist`
                : `Rate and review ${film.title}`
            }
            onClick={() => controls.request(film, type)}
          >
            {content(type)}
          </button>
        ) : (
          <a key={type} className="fx-button" href={signIn}>
            {content(type)}
          </a>
        )
      )}
    </div>
  );
}
