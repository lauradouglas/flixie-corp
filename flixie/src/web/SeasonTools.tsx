import { eligibleSeason, updateReminder } from './seasonReminder';
import { useState } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './memberActions';
import { object, list, text } from './models';
import { episodeReleased, type ShowEpisode } from './showSeasons';
import { Sheet, ErrorState } from './components';
export function episodeBatch(items: ShowEpisode[], through: number) {
  return items
    .filter((e) => e.number <= through && !e.watched && episodeReleased(e) && e.season > 0)
    .map(({ id, season, number }) => ({ id, season, number, previous: null }));
}
export function seasonFinished(items: ShowEpisode[], count: number) {
  return (
    !!count &&
    items.length === count &&
    items.every((e, i) => e.number === i + 1 && episodeReleased(e) && e.watched)
  );
}
export function SeasonTools({
  showId,
  season,
  episodes,
  total,
  disabled,
  reload,
  changed,
}: {
  showId: number;
  season: number;
  episodes: ShowEpisode[];
  total: number;
  disabled: boolean;
  reload: () => void;
  changed: boolean;
}) {
  const { api, user } = useSession(),
    task = useMemberAction();
  const base = '/shows/' + showId + '/season-ratings';
  const ratings = useLoad(base + ':' + user.id, async (signal) => {
    const result = object(await api.request(base, { signal }));
    if (result.showId !== showId || !Array.isArray(result.seasons))
      throw Error('Season ratings unavailable.');
    return list(result.seasons).map(object);
  });
  const [panel, set] = useState<'catch' | 'rate' | ''>(''),
    [through, select] = useState(0),
    [score, setScore] = useState(''),
    [undo, remember] = useState<{ revision: string; episodes: ReturnType<typeof episodeBatch> }>();
  const active = ratings.data?.find((r) => r.seasonNumber === season),
    eligible = episodes.filter((e) => !e.watched && episodeReleased(e));
  const selected = episodeBatch(episodes, through);
  const completed = seasonFinished(episodes, total);
  const endpoint = '/users/' + user.id + '/shows/' + showId + '/episodes/progress';
  function saveBatch(revert = false) {
    const batch = revert ? undo.episodes : selected;
    task.run(
      async () => {
        const result = object(
          await api.request(endpoint, {
            method: 'PATCH',
            body: revert
              ? { action: 'undo', episodes: batch, revision: undo.revision, restoreWatched: false }
              : { action: 'mark', episodes: batch, watchedAt: null },
          }),
        );
        const done = new Set(list(result.episodeIds));
        if (!batch.every((e) => done.has(e.id)) || (!revert && !text(result.revision))) {
          remember(undefined);
          set('');
          reload();
          throw Error('Some episodes have changed. Review the updated season.');
        }
        if (revert) updateReminder(user.id, showId, season, 'remove');
        else if (
          seasonFinished(
            episodes.map((e) => (done.has(e.id) ? { ...e, watched: true } : e)),
            total,
          )
        )
          updateReminder(user.id, showId, season, 'check');
        remember(revert ? undefined : { revision: text(result.revision), episodes: batch });
        set('');
        reload();
      },
      revert ? 'Catch-up undone.' : 'Progress saved.',
    );
  }
  function rate(remove = false) {
    task.run(
      async () => {
        await submitScore(api, showId, season, score, remove);
        updateReminder(user.id, showId, season, 'remove');
        ratings.retry();
        set('');
      },
      remove ? 'Rating removed.' : 'Season rating saved.',
    );
  }
  return (
    <div className="fxt-season">
      {changed && completed && active?.canRate === true && active.userRating == null && (
        <strong role="status">Finished season {season}? Give it a rating.</strong>
      )}
      {ratings.error && <ErrorState message={ratings.error} retry={ratings.retry} />}
      <div className="fxt-line">
        {active?.canRate === true && (
          <button
            disabled={task.busy}
            className="fx-button"
            onClick={() => {
              task.clear();
              setScore(active.userRating ? String(active.userRating) : '');
              set('rate');
            }}
          >
            {active.userRating ? 'Your season rating · ' + active.userRating + '/10' : 'Rate season'}
          </button>
        )}
        {['friends', 'community'].map((key) => {
          const value = object(active?.[key]);
          return (
            value.average != null && (
              <small key={key}>
                {key === 'friends' ? 'Friends' : 'Community'} · {String(value.average)}/10
              </small>
            )
          );
        })}
        {!!eligible.length && (
          <button
            className="fx-button"
            disabled={disabled || task.busy}
            onClick={() => {
              task.clear();
              select(eligible.at(-1).number);
              set('catch');
            }}
          >
            Catch up
          </button>
        )}
        {undo && (
          <button className="fx-text-button" disabled={disabled || task.busy} onClick={() => saveBatch(true)}>
            Undo catch-up
          </button>
        )}
      </div>
      {!panel && task.error && <p role="alert">{task.error}</p>}
      {task.notice && <p role="status">{task.notice}</p>}
      {panel && (
        <Sheet
          title={panel === 'rate' ? 'Rate season ' + season : 'Catch up on season ' + season}
          presentation={panel === 'rate' ? 'modal' : 'sheet'}
          onClose={() => set('')}
          dismissible={!task.busy}
        >
          <div className="fxt-stack">
            {panel === 'rate' ? (
              <>
                <SeasonScore score={score} setScore={setScore} disabled={task.busy} save={() => rate()} />
                {active?.userRating != null && (
                  <button className="fx-text-button" disabled={task.busy} onClick={() => rate(true)}>
                    Remove rating
                  </button>
                )}
              </>
            ) : (
              <>
                <label>
                  Watched through
                  <select value={through} onChange={(e) => select(Number(e.target.value))}>
                    {eligible.map((e) => (
                      <option key={e.id} value={e.number}>
                        Episode {e.number}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  Mark {selected.length} unwatched {selected.length === 1 ? 'episode' : 'episodes'} in season{' '}
                  {season} without adding a watch date. Existing watches stay unchanged.
                </p>
                <button
                  className="fx-button fx-primary"
                  disabled={task.busy || disabled || !selected.length}
                  onClick={() => saveBatch()}
                >
                  Mark {selected.length} watched
                </button>
              </>
            )}
            {task.error && <p role="alert">{task.error}</p>}
          </div>
        </Sheet>
      )}
    </div>
  );
}

async function submitScore(
  api: ReturnType<typeof useSession>['api'],
  showId: number,
  season: number,
  score: string,
  remove = false,
) {
  const result = object(
    await api.request('/shows/' + showId + '/season-ratings/' + season, {
      method: remove ? 'DELETE' : 'PUT',
      body: remove ? undefined : { rating: Number(score) },
    }),
  );
  if (!remove && (result.seasonNumber !== season || result.rating !== Number(score)))
    throw Error('Couldn’t confirm the season rating.');
}
function SeasonScore({
  score,
  setScore,
  disabled,
  save,
}: {
  score: string;
  setScore: (value: string) => void;
  disabled: boolean;
  save: () => void;
}) {
  return (
    <>
      <label>
        Season rating out of 10
        <select disabled={disabled} value={score} onChange={(e) => setScore(e.target.value)}>
          <option value="">Choose a score</option>
          {Array.from({ length: 19 }, (_, i) => 10 - i / 2).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <p>This keeps your overall show rating separate.</p>
      <button className="fx-button fx-primary" disabled={!score || disabled} onClick={save}>
        Save rating
      </button>
    </>
  );
}
export function HomeSeasonReminder({ revision }: { revision: number }) {
  const { api, user } = useSession(),
    task = useMemberAction();
  const [open, setOpen] = useState(false),
    [score, setScore] = useState('');
  const { data: item, updateData } = useLoad(user.id + ':' + revision, (signal) =>
    eligibleSeason(api, user.id, signal),
  );
  if (!item) return task.notice ? <p role="status">{task.notice}</p> : null;
  const { showId, season, title } = item;
  function clear(action: 'remove' | 'dismiss') {
    updateReminder(user.id, showId, season, action);
    updateData(() => null);
    setOpen(false);
    setScore('');
  }
  return (
    <aside className="fxt-invite">
      <strong>
        How was {title} season {season}?
      </strong>
      <div className="fxt-line">
        <button className="fx-button fx-primary" onClick={() => setOpen(true)}>
          Rate season
        </button>
        <button className="fx-text-button" onClick={() => clear('dismiss')}>
          Dismiss
        </button>
      </div>
      {open && (
        <Sheet
          title={title + ' · Season ' + season}
          presentation="modal"
          dismissible={!task.busy}
          onClose={() => setOpen(false)}
        >
          <div className="fxt-stack">
            <SeasonScore
              disabled={task.busy}
              score={score}
              setScore={setScore}
              save={() =>
                task.run(async () => {
                  await submitScore(api, showId, season, score);
                  clear('remove');
                }, 'Season rating saved.')
              }
            />
            {task.error && <p role="alert">{task.error}</p>}
          </div>
        </Sheet>
      )}
    </aside>
  );
}
