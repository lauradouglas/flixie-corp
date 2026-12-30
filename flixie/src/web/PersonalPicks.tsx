import { useRef, useState } from 'react';
import { SlidersHorizontal, RotateCcw } from 'lucide-react';
import { Link, Poster, Sheet, ErrorState } from './components';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './memberActions';
import { object, list, film, text, type Film } from './models';
import { titlePath } from './routing';
export function recommendationFilms(value: unknown) {
  if (!Array.isArray(value)) throw Error('Your recommendations could not be loaded.');
  return value.map((r) =>
    film(
      r,
      ['tv', 'show'].includes(text(object(r).mediaType, text(object(r).media_type)).toLowerCase())
        ? 'show'
        : 'movie',
    ),
  );
}
export function usePersonalPicks() {
  const { api, user } = useSession(),
    [revision, setRevision] = useState(0),
    [hidden, setHidden] = useState<Film[]>([]),
    task = useMemberAction();
  const key = (f: Film) => f.kind + f.id;
  const feed = useLoad(user.id + ':' + revision, async (signal) => {
    const seed = api
      .request('/recommendations/from-highly-rated', { signal })
      .then((v) => new Set(recommendationFilms(object(v).recommendations ?? v).map(key)))
      .catch(() => new Set<string>());
    const items = recommendationFilms(
      await api.request(
        '/users/' +
          user.id +
          '/recommendations?includeShows=true' +
          (revision ? '&refresh=true&refreshProfile=false' : ''),
        { signal },
      ),
    );
    const related = await Promise.race([
      seed,
      new Promise<Set<string>>((resolve) => setTimeout(() => resolve(new Set()), 150)),
    ]);
    return items.sort((a, b) => Number(related.has(key(b))) - Number(related.has(key(a))));
  });
  function toggle(item: Film, undo = false) {
    task.run(async () => {
      await api.request('/users/' + user.id + '/' + item.kind + 's/' + item.id + '/not-interested', {
        method: undo ? 'DELETE' : 'POST',
        body: undo ? undefined : {},
      });
      setHidden((old) => (undo ? old.filter((f) => key(f) !== key(item)) : [...old, item]));
    });
  }
  const last = hidden.at(-1);
  return {
    isHidden: (f: Film) => hidden.some((item) => key(f) === key(item)),
    picks: (feed.data ?? []).filter((f) => !hidden.some((item) => key(f) === key(item))),
    reason: (f: Film) => (
      <>
        {text(list(f.raw.reasons)[0]) || 'Based on your taste'}{' '}
        <button className="fx-text-button" disabled={task.busy} onClick={() => toggle(f)}>
          Not for me
        </button>
      </>
    ),
    tools: (
      <div className="fxt-line fxt-tune">
        <TuneButton onFinish={() => setRevision((r) => r + 1)} />
        <Link className="fx-text-button" to="/app/collections">
          Collections
        </Link>
        {last && (
          <button className="fx-text-button" disabled={task.busy} onClick={() => toggle(last, true)}>
            <RotateCcw size={16} />
            Undo hiding {last.title}
          </button>
        )}
        {task.error && <p role="alert">{task.error}</p>}
        {feed.error && (
          <button className="fx-text-button" onClick={feed.retry}>
            Retry personal picks
          </button>
        )}
      </div>
    ),
  };
}
export function TuneButton({ onFinish }: { onFinish?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="fx-text-button" onClick={() => setOpen(true)}>
        <SlidersHorizontal size={16} />
        Tune your picks
      </button>
      {open && (
        <Tune
          close={(changed) => {
            if (changed) onFinish?.();
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
type Choice = 'INTERESTED' | 'NOT_FOR_ME' | 'SKIP';
type Step = { choice: Choice; item: Film; revision: string };
function Tune({ close }: { close: (changed: boolean) => void }) {
  const { api, user } = useSession(),
    task = useMemberAction(),
    path = '/users/' + user.id + '/taste-swipes';
  const start = useRef<{ x: number; y: number }>(null);
  const [steps, setSteps] = useState<Step[]>([]),
    [changed, setChanged] = useState(false);
  const pool = useLoad(user.id, async (signal) =>
    list(object(await api.request(path, { signal })).items)
      .slice(0, 5)
      .map((r) => {
        const item = object(r);
        return film({ ...item, id: item.movieId, releaseDate: String(item.year ?? '') });
      }),
  );
  const current = pool.data?.[steps.length],
    last = steps.at(-1);
  function choose(choice: Choice, undo = false) {
    const item = undo ? last?.item : current;
    if (!item) return;
    task.run(async () => {
      let revision = text(item.raw.revision);
      if (choice !== 'SKIP') {
        const body = {
          operationId: crypto.randomUUID(),
          expectedRevision: (undo ? last.revision : revision) || null,
          ...(undo ? {} : { choice }),
        };
        const result = object(
          await api.request(path + '/' + item.id + (undo ? '/undo' : ''), { method: 'PUT', body }),
        );
        revision = text(result.revision);
        if (!revision) throw Error('Couldn’t confirm this choice. Reopen Tune your picks.');
        setChanged(true);
        if (undo)
          pool.updateData((items) =>
            items.map((f) => (f.id === item.id ? { ...f, raw: { ...f.raw, revision } } : f)),
          );
      }
      setSteps((old) => (undo ? old.slice(0, -1) : [...old, { item, choice, revision }]));
    });
  }
  return (
    <Sheet
      title="Tune your picks"
      onClose={() => close(changed)}
      dismissible={!task.busy}
      className="fxt-tune-sheet"
    >
      {pool.error ? (
        <ErrorState message={pool.error} retry={pool.retry} />
      ) : pool.loading ? (
        <p role="status">Finding films…</p>
      ) : current ? (
        <div className="fxt-stack">
          <p className="fx-muted">
            Film {steps.length + 1} of {pool.data.length} · Swipe right for interested or left to pass. Your
            choices are private.
          </p>
          <div
            key={current.id}
            className="fxt-swipe"
            onPointerDown={(e) => {
              start.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerCancel={() => (start.current = null)}
            onPointerUp={(e) => {
              if (!start.current) return;
              const dx = e.clientX - start.current.x,
                dy = e.clientY - start.current.y;
              start.current = null;
              if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4)
                choose(dx > 0 ? 'INTERESTED' : 'NOT_FOR_ME');
            }}
          >
            <Poster film={current} />
            <div>
              <h3 aria-live="polite">{current.title}</h3>
              <small>{[current.releaseDate, ...current.genres].filter(Boolean).join(' · ')}</small>
              <p>{current.overview}</p>
            </div>
          </div>
          <div className="fxt-line">
            <button className="fx-button" disabled={task.busy} onClick={() => choose('NOT_FOR_ME')}>
              Not for me
            </button>
            <button className="fx-text-button" disabled={task.busy} onClick={() => choose('SKIP')}>
              Skip
            </button>
            <button
              className="fx-button fx-primary"
              disabled={task.busy}
              onClick={() => choose('INTERESTED')}
            >
              Interested
            </button>
          </div>
          <Link className="fx-text-button" to={titlePath(current.id)}>
            View film details
          </Link>
        </div>
      ) : (
        <p role="status">{last ? 'That’s all for now.' : 'No more films to tune right now.'}</p>
      )}
      {task.error && <p role="alert">{task.error}</p>}
      <div className="fxt-line">
        {last && (
          <button className="fx-text-button" disabled={task.busy} onClick={() => choose(last.choice, true)}>
            Undo
          </button>
        )}
        <button className="fx-button" disabled={task.busy} onClick={() => close(changed)}>
          Finish
        </button>
      </div>
    </Sheet>
  );
}
