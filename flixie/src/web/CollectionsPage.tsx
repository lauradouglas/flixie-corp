import { useState } from 'react';
import { ArrowRight, ChevronLeft } from 'lucide-react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { object, text, list, film, type JsonObject } from './models';
import { Sheet, FilmCard, Link, Poster, ErrorState } from './components';
import { useMemberAction } from './memberActions';
import type { PageActions } from './pages';

export function collectionTitles(row: JsonObject) {
  return Array.isArray(row.films)
    ? row.films.map((f) => film(f))
    : list(row.items).map((i) => film(object(i).movie));
}
export default function CollectionsPage({ actions }: { actions: PageActions }) {
  const { api, user } = useSession(),
    params = new URLSearchParams(window.location.search);
  const franchise = params.get('series') || '',
    id = params.get('list') || '',
    page = Math.max(1, Math.min(1000, Number.parseInt(params.get('page')) || 1));
  const series = /^[1-9]\d{0,9}$/.test(franchise),
    curated = /^[\w-]{1,80}$/.test(id) && !series;
  const url = series
    ? '/movies/collections/' + franchise
    : curated
      ? '/curated-lists/' + id
      : '/curated-lists?page=' + page;
  const data = useLoad(user.id + url, async (signal) => {
    const row = object(await api.request(url, { signal, public: !series }));
    return (series || curated ? [row] : list(row.items).map(object)).map((item) => ({
      item,
      films: collectionTitles(item),
    }));
  });
  const current = data.data?.[0];
  const [revision, refresh] = useState(0);
  const base = '/users/me/flixie-lists/' + id;
  const progress = useLoad(user.id + ':' + url + ':' + revision, async (signal) =>
    curated ? object(await api.request(base + '/progress', { signal })) : null,
  );
  const credited = new Set(
    list(progress.data?.items)
      .map(object)
      .filter((row) => row.watched === true)
      .map((row) => row.movieId),
  );
  return (
    <div className="fxt-page">
      {(curated || series) && (
        <Link className="fx-text-button" to="/app/collections">
          <ChevronLeft size={18} />
          All Flixie collections
        </Link>
      )}
      {data.error ? (
        <ErrorState message={data.error} retry={data.retry} />
      ) : data.loading ? (
        <p role="status">Loading collections…</p>
      ) : series || curated ? (
        current && (
          <>
            <h1>{text(current.item.title) || text(current.item.name)}</h1>
            <p>{text(current.item.description) || text(current.item.overview)}</p>
            {curated ? (
              <Progress key={id} base={base} item={current.item} progress={progress} />
            ) : (
              <p>
                {current.films.filter((f) => f.raw.watched).length} of {current.films.length} films watched
              </p>
            )}
            {series && <WatchRest key={franchise} films={current.films} actions={actions} />}
            <div className="fxt-films">
              {current.films.map((f) => (
                <FilmCard
                  key={f.id}
                  film={f}
                  saved={actions.saved(f)}
                  onSave={actions.save}
                  busy={actions.busyIds.has('movie:' + f.id)}
                >
                  {curated && credited.has(f.id) && <small>Watched and rated</small>}
                  {f.raw.watched === true && (
                    <small>Watched {f.raw.rating ? String(f.raw.rating) + '/10' : ''}</small>
                  )}
                  <button
                    className="fx-text-button"
                    onClick={() =>
                      actions.open({
                        type: 'log',
                        film: f,
                        onSaved: () => {
                          if (series) data.retry();
                          else refresh((n) => n + 1);
                        },
                      })
                    }
                  >
                    Log watch
                  </button>
                </FilmCard>
              ))}
            </div>
          </>
        )
      ) : (
        <>
          <h1>Flixie collections</h1>
          {!data.data.length && (
            <p>No collections here yet. You can also open film series from a film’s page.</p>
          )}
          {data.data.map(({ item, films }) => (
            <Link
              key={text(item.id)}
              className="fxt-collection"
              to={'/app/collections?list=' + encodeURIComponent(text(item.id))}
            >
              <div>
                {films.slice(0, 4).map((f) => (
                  <Poster film={f} key={f.id} />
                ))}
              </div>
              <span>
                <strong>{text(item.title)}</strong>
                <small>{text(item.description)}</small>
              </span>
              <ArrowRight />
            </Link>
          ))}
          <div className="fxt-line">
            {page > 1 && (
              <Link className="fx-button" to={'/app/collections?page=' + (page - 1)}>
                Previous
              </Link>
            )}
            {data.data.length === 25 && (
              <Link className="fx-button" to={'/app/collections?page=' + (page + 1)}>
                Next
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}
function Progress({
  base,
  item,
  progress,
}: {
  base: string;
  item: JsonObject;
  progress: ReturnType<typeof useLoad<JsonObject | null>>;
}) {
  const { api } = useSession(),
    task = useMemberAction();
  const from = Date.parse(text(item.challengeStartsAt)),
    end = Date.parse(text(item.challengeEndsAt)),
    active = from <= Date.now() && Date.now() < end;
  if (progress.error) return <ErrorState message={progress.error} retry={progress.retry} />;
  const p = progress.data;
  if (!p) return <p>Checking progress…</p>;
  return (
    <section>
      <h2>
        {p.completedAt
          ? 'Challenge complete'
          : p.joined
            ? 'Your progress'
            : active
              ? text(item.joinHeading) || 'Join the challenge'
              : 'Your progress'}
      </h2>
      <p>
        {Number(p.watched)} of {Number(p.required ?? p.total)} watched and rated
      </p>
      {active && (
        <p>
          {item.watchRule === 'ANY_WATCH'
            ? 'Previous watches count.'
            : 'Log and rate each film during the challenge.'}{' '}
          Ends {new Date(end).toLocaleDateString('en-GB')}.
        </p>
      )}
      {!active && Number.isFinite(end) && Date.now() >= end && <p>This challenge has ended.</p>}
      {task.error && <p role="alert">{task.error}</p>}
      <div className="fxt-line">
        {active && !p.joined && (
          <button
            className="fx-button fx-primary"
            disabled={task.busy}
            onClick={() =>
              task.run(async () => {
                await api.request(base + '/join', { method: 'POST', body: {} });
                progress.retry();
              })
            }
          >
            Join challenge
          </button>
        )}
        <button
          className="fx-button"
          disabled={task.busy}
          onClick={() =>
            task.run(async () => {
              const updated = object(
                await api.request(base + '/refresh-progress', { method: 'POST', body: {} }),
              );
              progress.updateData(() => updated);
            })
          }
        >
          Refresh progress
        </button>
      </div>
    </section>
  );
}

export function remainingFilms(films: ReturnType<typeof film>[], saved: PageActions['saved']) {
  return films.filter((f) => f.raw.watched === false && !f.raw.onWatchlist && !saved(f));
}
function WatchRest({ films, actions }: { films: ReturnType<typeof film>[]; actions: PageActions }) {
  const { api, user } = useSession(),
    action = useMemberAction();
  const remaining = remainingFilms(films, actions.saved);
  const [selection, set] = useState<number[] | null>(null),
    [count, update] = useState(0);
  async function save() {
    let ids = remaining.map((f) => f.id).filter((id) => selection.includes(id));
    const pending = new Set(ids);
    try {
      for (let i = 0; i < ids.length; i += 25) {
        api.assertIdentity(user.externalId);
        const movieIds = ids.slice(i, i + 25);
        const response = object(
          await api.request('/users/' + encodeURIComponent(user.id) + '/movies/watchlist?receipt=true', {
            method: 'POST',
            body: { movieIds },
          }),
        );
        api.assertIdentity(user.externalId);
        for (const row of list(response.saved).map(object))
          if (
            row.userId === user.id &&
            row.removed === false &&
            text(row.id) &&
            typeof row.movieId === 'number' &&
            movieIds.includes(row.movieId)
          )
            pending.delete(row.movieId);
      }
    } finally {
      api.assertIdentity(user.externalId);
      update(ids.length - pending.size);
      set(pending.size ? [...pending] : null);
      actions.refreshLibrary?.();
    }
    if (pending.size)
      throw Error('Some films were not confirmed. Review the remaining selection and try again.');
  }
  return (
    <>
      {count > 0 && <p role="status">Added {count} to your watchlist.</p>}
      {remaining.length > 0 && (
        <button
          className="fx-button"
          onClick={() => {
            action.clear();
            set(remaining.map((f) => f.id));
          }}
        >
          Watch the rest
        </button>
      )}
      {selection && (
        <Sheet title="Watch the rest" onClose={() => set(null)} dismissible={!action.busy}>
          <p>Choose unwatched films to add to your watchlist.</p>
          {remaining.map((f) => (
            <label className="fxt-row" key={f.id}>
              <input
                type="checkbox"
                disabled={action.busy}
                checked={selection.includes(f.id)}
                onChange={(e) =>
                  set(e.target.checked ? [...selection, f.id] : selection.filter((x) => x !== f.id))
                }
              />
              {f.title}
            </label>
          ))}
          {action.error && <p role="alert">{action.error}</p>}
          <button
            className="fx-button fx-primary"
            disabled={action.busy || !selection.length}
            onClick={() => action.run(save)}
          >
            Add {selection.length} to watchlist
          </button>
        </Sheet>
      )}
    </>
  );
}
