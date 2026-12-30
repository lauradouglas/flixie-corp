import { useState } from 'react';
import { object, list, text, viewDate, type DiaryEntry } from './models';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './memberActions';
import { ErrorState } from './components';
export function previousWatches(entry: DiaryEntry, rows: DiaryEntry[]) {
  return rows
    .filter(
      (r) =>
        r.id !== entry.id &&
        r.movie.id === entry.movie.id &&
        r.movie.kind === 'movie' &&
        Date.parse(r.watchedAt) < Date.parse(entry.watchedAt),
    )
    .sort((a, b) => Date.parse(b.watchedAt) - Date.parse(a.watchedAt));
}
export function WatchMemory({
  entry,
  rows,
  deleted,
}: {
  entry: DiaryEntry;
  rows: DiaryEntry[];
  deleted: () => void;
}) {
  const { user, api } = useSession(),
    task = useMemberAction(),
    [confirm, setConfirm] = useState(false);
  const [draft, setDraft] = useState<string>(),
    [previous, choose] = useState('');
  const earlier = previousWatches(entry, rows);
  const base = '/users/' + user.id + '/movie/',
    path = base + 'watches/' + encodeURIComponent(entry.id);
  const reflection = useLoad(entry.id, async (signal) => {
    if (!earlier.length) return null;
    const raw = object(await api.request(base + entry.movie.id + '/reflections', { signal }));
    return (
      list(raw.items)
        .map(object)
        .find((r) => r.watchEntryId === entry.id) ?? null
    );
  });
  const body = draft ?? text(reflection.data?.body),
    prior = earlier.find((r) => r.id === (previous || reflection.data?.previousWatchEntryId)) ?? earlier[0];
  return (
    <div className="fxt-stack">
      {prior && (
        <>
          <h3>Rewatch reflection</h3>
          {reflection.error ? (
            <ErrorState message={reflection.error} retry={reflection.retry} />
          ) : reflection.loading ? (
            <p>Checking for a reflection…</p>
          ) : (
            <>
              <label>
                Compare with
                <select value={prior.id} onChange={(e) => choose(e.target.value)}>
                  {earlier.map((r) => (
                    <option key={r.id} value={r.id}>
                      {viewDate(r.watchedAt)}
                      {r.rating ? ' · ' + r.rating + '/10' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {prior.notes && <p className="fx-muted">{prior.notes}</p>}
              <label>
                What felt different this time? Only you can see this.
                <textarea value={body} maxLength={1000} onChange={(e) => setDraft(e.target.value)} />
              </label>
              <button
                className="fx-button"
                disabled={!body.trim() || task.busy}
                onClick={() =>
                  task.run(async () => {
                    const result = object(
                      await api.request(path + '/reflection', {
                        method: 'PUT',
                        body: { body: body.trim(), previousWatchEntryId: prior.id },
                      }),
                    );
                    if (result.watchEntryId !== entry.id)
                      throw Error('Couldn’t confirm your reflection. Reopen the watch to check.');
                    reflection.updateData(() => result);
                  }, 'Private reflection saved.')
                }
              >
                Save reflection
              </button>
            </>
          )}
        </>
      )}
      {task.notice && <p role="status">{task.notice}</p>}
      {task.error && <p role="alert">{task.error}</p>}
      {confirm ? (
        <>
          <p>
            Delete this watch of {entry.movie.title} and its private notes? Other watches and posted reviews
            stay in place.
          </p>
          <div className="fxt-line">
            <button disabled={task.busy} className="fx-button" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="fx-button fxt-danger"
              disabled={task.busy}
              onClick={() =>
                task.run(async () => {
                  await api.request(path, { method: 'DELETE' });
                  deleted();
                })
              }
            >
              Confirm deletion
            </button>
          </div>
        </>
      ) : (
        <button className="fx-text-button fxt-danger" onClick={() => setConfirm(true)}>
          Delete watch
        </button>
      )}
    </div>
  );
}
