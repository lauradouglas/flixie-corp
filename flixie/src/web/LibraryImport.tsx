import { saveImport, restoreImport, forgetImport } from './importCheckpoint';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, FileUp } from 'lucide-react';
import { useSession } from './auth';
import { Link, Sheet, ErrorState } from './components';
import { useLoad, errorMessage } from './hooks';
import { readExports } from './importFiles';
import { transfer, type Match, type Preview } from './libraryTransfer';
function Correct({
  entry,
  choose,
  close,
}: {
  entry: Preview;
  choose: (m: Match) => void;
  close: () => void;
}) {
  const { api } = useSession(),
    [input, set] = useState(entry.title),
    [query, search] = useState(entry.title);
  useEffect(() => {
    const timer = setTimeout(() => search(input.trim()), 300);
    return () => clearTimeout(timer);
  }, [input]);
  const found = useLoad(query, (signal) => (query ? api.search(query, signal) : Promise.resolve([])));
  const matches = found.data?.filter((f) => f.kind === entry.mediaType);
  return (
    <Sheet title={'Match ' + entry.title} onClose={close}>
      <div className="fxt-stack">
        <input
          aria-label="Find a match"
          type="search"
          value={input}
          onChange={(e) => set(e.target.value)}
        />
        {found.error ? (
          <ErrorState message={found.error} retry={found.retry} />
        ) : found.loading || input.trim() !== query ? (
          <p>Searching…</p>
        ) : matches?.length ? (
          matches.map((f) => (
            <button
              className="fx-button"
              key={f.id}
              onClick={() =>
                choose({
                  id: f.id,
                  title: f.title,
                  year: Number(f.releaseDate.slice(0, 4)) || undefined,
                  mediaType: f.kind,
                })
              }
            >
              {f.title} {f.releaseDate.slice(0, 4)}
            </button>
          ))
        ) : (
          <p>No matches yet. Try another title.</p>
        )}
      </div>
    </Sheet>
  );
}
export default function LibraryImport({ onChanged }: { onChanged: () => void }) {
  const { api, user, dismissImport } = useSession(),
    [restored] = useState(() => restoreImport(user.id)),
    [remember, keep] = useState(restored?.remember ?? false),
    [storageIssue, warn] = useState(false),
    [rows, setRows] = useState<Preview[]>(restored?.rows ?? []),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [note, setNote] = useState(
      restored ? 'Progress restored. Review your remaining titles before continuing.' : '',
    );
  const [ratings, setRatings] = useState(restored?.ratings ?? true),
    [watch, setWatch] = useState(restored?.watch ?? true),
    [page, setPage] = useState(0),
    [issues, setIssues] = useState(false),
    [correct, setCorrect] = useState<Preview>();
  const [confirm, setConfirm] = useState(false),
    live = useRef(true),
    stop = useRef(false),
    running = useRef(false);
  useEffect(() => {
    live.current = true;
    dismissImport?.();
    return () => {
      live.current = false;
      stop.current = true;
    };
  }, []);
  useEffect(() => {
    warn(!saveImport(user.id, { rows, ratings, watch }, remember));
  }, [user.id, rows, ratings, watch, remember]);
  const pending = rows.filter(
    (r) => !r.done && !r.skip && ((ratings && r.rating) || (watch && r.watchlist)),
  );
  const ready = pending.filter((r) => r.match),
    unresolved = pending.filter((r) => !r.resolved && !r.match);
  const visible = issues ? pending.filter((r) => !r.match || r.failed) : rows;
  const start = Math.min(page, Math.max(0, Math.ceil(visible.length / 30) - 1)) * 30;
  async function process(files?: File[], commit = false) {
    if (running.current) return;
    running.current = true;
    stop.current = false;
    setConfirm(false);
    setError('');
    setBusy(commit ? 'Importing' : 'Checking titles');
    let all = rows,
      changed = false;
    try {
      if (files) {
        const { rows: next, skipped, conflicts } = await readExports(files);
        if (!live.current) return;
        all = next;
        setPage(0);
        setIssues(false);
        setRows(next);
        setRatings(true);
        setWatch(true);
        setNote(
          [
            skipped ? skipped + ' invalid or unsupported rows skipped.' : '',
            conflicts ? conflicts + ' conflicting ratings. Kept the first rating for each.' : '',
          ].join(' '),
        );
      }
      const subset = files ? all : commit ? ready : unresolved;
      await transfer(
        api,
        user,
        subset,
        commit,
        ratings,
        watch,
        () => {
          changed = changed || commit;
          if (live.current) setRows([...all]);
        },
        () => stop.current || !live.current,
      );
    } catch (e) {
      if (live.current) setError(errorMessage(e));
    } finally {
      if (changed) onChanged();
      running.current = false;
      if (live.current) setBusy('');
    }
  }
  function update() {
    setRows([...rows]);
  }
  const saved = rows.filter((r) => r.done);
  return (
    <div className="fxt-page">
      <Link className="fx-text-button" to="/app/settings">
        <ChevronLeft size={18} />
        Settings
      </Link>
      <h1>Import your library</h1>
      <p>
        Choose your Letterboxd export ZIP, or ratings and watchlist CSV files from Letterboxd or IMDb.
        Select both files together to combine them.
      </p>
      <div className="fxt-invite">
        <FileUp />
        <label>
          <strong>Choose exports</strong>
          <input
            aria-label="Choose exports"
            type="file"
            multiple
            accept=".csv,.zip"
            disabled={!!busy}
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = '';
              if (files.length) void process(files);
            }}
          />
        </label>
      </div>
      <p className="fx-muted">
        Up to 20 MB. Files stay in this browser. Flixie receives title details for matching. You’ll review
        matches before anything is added.
      </p>
      {error && <p role="alert">{error}</p>}
      {!!rows.length && (
        <section>
          <h2>
            Review {rows.length} {rows.length === 1 ? 'title' : 'titles'}
          </h2>
          <p role="status">
            {saved.length} imported · {ready.length} ready · {pending.length - ready.length} to check
            {saved.some((r) => r.kept) ? ' · Existing entries kept' : ''}
          </p>
          {note && <p>{note}</p>}
          {storageIssue ? (
            <p role="alert">Your browser couldn't save this preview. Keep this page open to continue.</p>
          ) : (
            <p>Progress is saved in this tab. You can leave and resume from Settings.</p>
          )}
          <label className="fxt-row">
            <input
              type="checkbox"
              checked={remember}
              disabled={!!busy}
              onChange={(e) => keep(e.target.checked)}
            />
            Keep titles and ratings in this browser for seven days
          </label>
          <button
            disabled={!!busy}
            className="fx-text-button"
            onClick={() => {
              forgetImport(user.id);
              setRows([]);
              setNote('');
              setCorrect(undefined);
              keep(false);
              setError('');
            }}
          >
            Clear preview and saved progress
          </button>
          <div className="fxt-line">
            <label>
              <input
                disabled={!!busy}
                type="checkbox"
                checked={ratings}
                onChange={() => setRatings(!ratings)}
              />{' '}
              Ratings
            </label>
            <label>
              <input disabled={!!busy} type="checkbox" checked={watch} onChange={() => setWatch(!watch)} />{' '}
              Watchlist
            </label>
            <label>
              <input
                type="checkbox"
                checked={issues}
                onChange={() => {
                  setIssues(!issues);
                  setPage(0);
                }}
              />{' '}
              Needs attention
            </label>
          </div>
          <div className="fxt-line">
            {!!unresolved.length && !busy && (
              <button className="fx-button" onClick={() => process()}>
                Continue matching
              </button>
            )}
            {busy ? (
              <button
                className="fx-button"
                onClick={() => {
                  stop.current = true;
                  setBusy('Pausing');
                }}
              >
                {busy}… Pause
              </button>
            ) : (
              <button
                className="fx-button fx-primary"
                disabled={!ready.length}
                onClick={() => setConfirm(true)}
              >
                Import {ready.length} ready
              </button>
            )}
            {!!saved.length && (
              <Link to="/app/watchlist" className="fx-text-button">
                Open Watchlist
              </Link>
            )}
          </div>
          {visible.slice(start, start + 30).map((r, i) => (
            <div className="fxt-row" key={start + i}>
              <span>
                <strong>
                  {r.title} {r.year}
                </strong>
                <small>
                  {r.mediaType === 'show' ? 'TV' : 'Film'}
                  {r.rating ? ' · ' + r.rating + '/10' : ''}
                  {r.watchlist ? ' · Watchlist' : ''}
                </small>
                <small>
                  {r.done
                    ? 'Imported'
                    : r.skip
                      ? 'Skipped'
                      : r.failed
                        ? 'Save unconfirmed. Check before retrying.'
                        : r.match
                          ? 'Matched to ' + r.match.title + ' ' + (r.match.year ?? '')
                          : r.resolved
                            ? 'Choose a match'
                            : 'Awaiting match'}
                </small>
              </span>
              {!r.done && (
                <div className="fxt-line">
                  {!r.skip && (
                    <button className="fx-text-button" disabled={!!busy} onClick={() => setCorrect(r)}>
                      {r.match ? 'Change' : 'Find match'}
                    </button>
                  )}
                  <button
                    className="fx-text-button"
                    disabled={!!busy}
                    onClick={() => {
                      r.skip = !r.skip;
                      update();
                    }}
                  >
                    {r.skip ? 'Include' : 'Skip'}
                  </button>
                </div>
              )}
            </div>
          ))}
          {visible.length > 30 && (
            <div className="fxt-line">
              <button className="fx-button" disabled={!start} onClick={() => setPage(start / 30 - 1)}>
                Previous
              </button>
              {start + 1}–{Math.min(visible.length, start + 30)} of {visible.length}
              <button
                className="fx-button"
                disabled={start + 30 >= visible.length}
                onClick={() => setPage(start / 30 + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
      {correct && (
        <Correct
          entry={correct}
          close={() => setCorrect(undefined)}
          choose={(m) => {
            correct.match = m;
            correct.failed = false;
            update();
            setCorrect(undefined);
          }}
        />
      )}
      {confirm && (
        <Sheet
          title={'Import ' + ready.length + (ready.length === 1 ? ' title?' : ' titles?')}
          onClose={() => setConfirm(false)}
        >
          <p>
            Only matched titles and your selected categories will be imported. Existing ratings stay
            unchanged. Rated titles count as watched. Episode progress and watch dates stay unchanged.
          </p>
          <div className="fxt-line">
            <button className="fx-button" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="fx-button fx-primary" onClick={() => process(undefined, true)}>
              Confirm import
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
