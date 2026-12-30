import { WatchCompanions } from './WatchCompanions';
import { object, text } from './models';
import { WatchMemory } from './WatchMemory';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import { useContext, useState, useMemo } from 'react';
import type { Film, DiaryEntry, Account } from './models';
import { DiaryViews } from './WeeklyDiary';
import { Sheet } from './components';
import { diaryDateKey } from './diaryDates';
import { useSession } from './auth';
import { errorMessage, useLoad } from './hooks';
import { WatchLog } from './WatchLog';
import { PlanFilmSearch } from './PlanFilmSearch';
import { Loading, ErrorState } from './components';
import { localCalendarDay } from './watchPlanCreation';
function EditMemory({
  user,
  entry,
  rows,
  close,
  saved,
  openReview,
}: {
  openReview?: boolean;
  user: Account;
  entry: DiaryEntry;
  rows: DiaryEntry[];
  close: () => void;
  saved: (date: string) => void;
}) {
  const { api } = useSession();
  const [cinema, setCinema] = useState(entry.watchedAtCinema),
    [recommend, choose] = useState(entry.recommended ?? null);
  const [friends, setFriends] = useState<string[]>([]),
    [outside, name] = useState(''),
    [draft] = useState(() => crypto.randomUUID());
  const [review, include] = useState(!!openReview),
    [headline, title] = useState(entry.review?.title || ''),
    [body, write] = useState(entry.review?.body || ''),
    [spoiler, flag] = useState(!!entry.review?.containsSpoilers);
  const [notes, setNotes] = useState(entry.notes),
    [date, setDate] = useState(diaryDateKey(entry.watchedAt) || ''),
    [rating, setRating] = useState(entry.rating?.toString() || '');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Sheet
      presentation="modal"
      dismissible={!busy}
      title={entry.movie.title}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="fx-visit-editor">
        <form
          className="fx-memory-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (review && (!body.trim() || !rating || recommend === null)) {
              setError('Add review text, a rating and a recommendation.');
              return;
            }
            const patch = {
              ...(recommend !== (entry.recommended ?? null) ? { recommended: recommend } : {}),
              ...(cinema !== entry.watchedAtCinema ? { watchedAtCinema: cinema } : {}),
              ...(date !== (diaryDateKey(entry.watchedAt) || '')
                ? {
                    watchedAt: new Date(
                      Math.min(new Date(date + 'T12:00:00').getTime(), Date.now()),
                    ).toISOString(),
                  }
                : {}),
              ...(rating !== (entry.rating?.toString() || '')
                ? { rating: rating ? Number(rating) : null }
                : {}),
              ...(notes !== entry.notes ? { notes: notes.trim() || null } : {}),
            };
            if (!review && !friends.length && !outside.trim() && !Object.keys(patch).length) {
              close();
              return;
            }
            setBusy(true);
            try {
              api.assertIdentity(user.externalId);
              const score = rating ? Number(rating) : null;
              if (friends.length || outside.trim()) {
                const result = await api.log(
                  user.id,
                  {
                    movieId: entry.movie.id,
                    watchEntryId: entry.id,
                    watchedAt: patch.watchedAt ?? entry.watchedAt,
                    rating: score,
                    recommended: recommend,
                    notes: notes.trim(),
                    watchedAtCinema: cinema,
                    companionIds: [...new Set([...(entry.companions ?? []).map((p) => p.id), ...friends])],
                    externalCompanionName: outside.trim() || undefined,
                  },
                  draft,
                );
                if (result.id !== entry.id) throw Error('Check your diary before retrying.');
                setFriends([]);
                name('');
              } else if (Object.keys(patch).length)
                await api.editMemory(user.externalId, user.id, entry.id, patch);
              if (review) {
                api.assertIdentity(user.externalId);
                const result = object(
                  await api.addMovieReview(user.id, entry.movie.id, entry.id, {
                    title: headline.trim(),
                    body: body.trim(),
                    containsSpoilers: spoiler,
                    rating: score,
                    recommended: recommend,
                  }),
                );
                if (!text(result.id) || result.watchEntryId !== entry.id)
                  throw Error('Check your diary before retrying this review.');
              }
              saved(date);
            } catch (e) {
              setError(errorMessage(e));
              setBusy(false);
            }
          }}
        >
          <label>
            Watch date
            <input
              type="date"
              required={!!diaryDateKey(entry.watchedAt)}
              value={date}
              max={localCalendarDay()}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Rating out of 10
            <input
              type="number"
              min={1}
              max={10}
              step={1}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            />
          </label>
          <label>
            Would you recommend it?
            <select
              value={recommend === null ? '' : recommend ? 'yes' : 'no'}
              onChange={(e) => choose(!e.target.value ? null : e.target.value === 'yes')}
            >
              <option value="">Undecided</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <label className="fx-watch-check">
            <input type="checkbox" checked={cinema} onChange={(e) => setCinema(e.target.checked)} />
            Watched at the cinema
          </label>
          {entry.companions?.length > 0 && (
            <p>
              Watched with {entry.companions.map((p) => p.username).join(', ')}. Existing shared watches
              stay linked.
            </p>
          )}
          {entry.externalCompanion ? (
            <p>Watched with {entry.externalCompanion}</p>
          ) : (
            <WatchCompanions
              existing={entry.companions?.map((p) => p.id)}
              selected={friends}
              externalName={outside}
              onChange={(ids, n) => {
                setFriends(ids);
                name(n);
              }}
            />
          )}
          <label>
            Private note
            <textarea value={notes} rows={4} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <label className="fx-watch-check">
            <input type="checkbox" checked={review} onChange={(e) => include(e.target.checked)} />
            {entry.review ? 'Edit review' : 'Write a review'}
          </label>
          {review && (
            <>
              <p>
                Your review is shared according to your profile settings. Your private note stays private.
              </p>
              <label>
                Review title
                <input maxLength={150} value={headline} onChange={(e) => title(e.target.value)} />
              </label>
              <label>
                Review
                <textarea
                  maxLength={5000}
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <label className="fx-watch-check">
                <input type="checkbox" checked={spoiler} onChange={(e) => flag(e.target.checked)} />
                Contains spoilers
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="fx-button fx-primary">
            Save changes
          </button>
        </form>
        {!busy && (
          <WatchMemory
            entry={entry}
            rows={rows}
            deleted={() => saved(diaryDateKey(entry.watchedAt) || '')}
          />
        )}
      </div>
    </Sheet>
  );
}

export function MemberDiary({
  user,
  revision,
  onSaved,
  initialMonth,
  initialWeek,
}: {
  initialWeek?: string;
  user: Account;
  revision: number;
  onSaved: (month?: string, week?: string) => void;
  initialMonth?: string;
}) {
  const { api } = useSession();
  const [linked, setLinked] = useState(() =>
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('entry'),
  );
  const [week, setWeek] = useState(initialWeek);
  const [edit, setEdit] = useState<DiaryEntry | null>(null),
    [log, setLog] = useState<{ date?: string; film?: Film } | null>(null);
  const cache = useContext(MemberCache);
  const movies = useMemberFeed(
    cache?.visits,
    user.id,
    (signal) => api.diary(user.id, false, signal),
    revision,
  );
  const shows = useLoad(`episodes:${user.id}:${revision}`, (signal) =>
    api.diaryEpisodes(user.externalId, user.id, signal),
  );
  const entries = useMemo(() => [...(movies.data || []), ...(shows.data || [])], [movies.data, shows.data]);
  const selected = edit ?? (linked ? movies.data?.find((e) => e.id === linked) : null);
  function saved(date?: string) {
    setLinked(null);
    if (cache) {
      cache.entries.snapshot = undefined;
      cache.visits.snapshot = undefined;
      cache.diary.snapshot = undefined;
      cache.watched.snapshot = undefined;
    }
    setEdit(null);
    setLog(null);
    onSaved(date?.slice(0, 7), week ? date || week : undefined);
  }
  return (
    <>
      {movies.refreshError && (
        <button className="fx-text-button" onClick={movies.retry}>
          Showing your last saved diary. Retry
        </button>
      )}
      {shows.error && (
        <button className="fx-text-button" onClick={shows.retry}>
          Couldn’t load episodes. Retry
        </button>
      )}
      {movies.error ? (
        <ErrorState message={movies.error} retry={movies.retry} />
      ) : movies.loading ? (
        <Loading layout="diary" label="Loading your diary…" />
      ) : (
        <DiaryViews
          entries={entries}
          initialMonth={initialMonth}
          initialWeek={week}
          onWeekChange={setWeek}
          onLog={(date) => setLog({ date })}
          onEdit={setEdit}
        />
      )}
      {linked && movies.data && !selected && <p role="status">This viewing is no longer in your diary.</p>}
      {selected && (
        <EditMemory
          rows={movies.data || []}
          openReview={linked === selected.id}
          key={selected.id}
          entry={selected}
          user={user}
          close={() => {
            setEdit(null);
            setLinked(null);
          }}
          saved={saved}
        />
      )}
      {log &&
        (log.film ? (
          <WatchLog
            film={log.film}
            initialDate={log.date}
            onClose={() => setLog(null)}
            onSaved={(_, date) => saved(date)}
          />
        ) : (
          <Sheet title="Log a film" onClose={() => setLog(null)}>
            <PlanFilmSearch films={[]} add={(film) => setLog({ ...log, film })} />
          </Sheet>
        ))}
    </>
  );
}
