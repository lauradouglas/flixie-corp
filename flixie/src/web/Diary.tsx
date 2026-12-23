import { useId, useMemo, useState } from "react";
import { collectionPageSize, ShowMore } from "./ShowMore";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  List,
  MessageSquare,
  Search,
} from "lucide-react";
import { Empty, ErrorState, Link, Loading, Poster, Sheet } from "./components";
import { useDiaryControls, type useDiaryPage } from './useDiaryPage';
import type { DiaryEntry } from "./models";
import { titlePath } from "./routing";
import {
  diaryCalendarDays,
  diaryDateKey,
  diaryDateLabel,
  indexDiary,
  type DatedEntry,
  shiftDiaryMonth,
} from "./diaryDates";

export function DiaryRow({ entry, date = diaryDateKey(entry.watchedAt) }: { entry: DiaryEntry; date?: string | null }) {
  const [reading, setReading] = useState(false);
  const key = date;
  return (
    <>
      <article className="fx-diary-entry">
        <div className="fx-diary-date">
          {key ? (
            <time dateTime={key}>
              <strong>{Number(key.slice(8))}</strong>
              <span>{diaryDateLabel(key, { month: "short" })}</span>
            </time>
          ) : (
            <span>Undated</span>
          )}
        </div>
        <Link to={titlePath(entry.movie.id)} className="fx-poster-button">
          <Poster film={entry.movie} />
        </Link>
        <div className="fx-diary-copy">
          <div className="fx-diary-title">
            <h3>
              <Link to={titlePath(entry.movie.id)}>{entry.movie.title}</Link>
            </h3>
            {entry.rating !== null && (
              <span
                className="fx-score"
                aria-label={`${entry.rating} out of 10`}
              >
                {entry.rating}
                <small>/10</small>
              </span>
            )}
          </div>
          {entry.notes && <p className="fx-diary-note">{entry.notes}</p>}
          {entry.watchedAtCinema && (
            <p className="fx-small fx-muted">At the cinema</p>
          )}
          {entry.review && (
            <button
              type="button"
              className="fx-text-button fx-diary-read"
              onClick={() => setReading(true)}
            >
              <MessageSquare size={16} aria-hidden="true" />
              Read your review
              {entry.review.containsSpoilers && (
                <span className="fx-spoiler-label">Spoilers</span>
              )}
            </button>
          )}
        </div>
      </article>
      {reading && (
        <ReviewReader entry={entry} onClose={() => setReading(false)} />
      )}
    </>
  );
}
export function ReviewReader({
  entry,
  onClose,
}: {
  entry: DiaryEntry;
  onClose: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const review = entry.review!;
  const key = diaryDateKey(entry.watchedAt);
  const hidden = review.containsSpoilers && !revealed;
  return (
    <Sheet
      title="Your review"
      presentation="modal"
      className="fx-review-reader"
      onClose={onClose}
    >
      <div className="fx-review-reader-content">
        <div className="fx-review-film">
          <Link
            to={titlePath(entry.movie.id)}
            onNavigate={onClose}
            className="fx-poster-button"
          >
            <Poster film={entry.movie} />
          </Link>
          <div>
            <h3>{entry.movie.title}</h3>
            {key && <p>Watched {diaryDateLabel(key)}</p>}
            {entry.rating !== null && (
              <span className="fx-score">
                {entry.rating}
                <small>/10</small>
              </span>
            )}
          </div>
        </div>
        {hidden ? (
          <div className="fx-review-spoiler">
            <Eye size={24} aria-hidden="true" />
            <h3>This review contains spoilers</h3>
            <p>Reveal it when you’re ready.</p>
            <button
              className="fx-button fx-primary"
              type="button"
              onClick={() => setRevealed(true)}
            >
              Reveal review
            </button>
          </div>
        ) : (
          <div className="fx-review-prose">
            {review.containsSpoilers && (
              <span className="fx-spoiler-label">Contains spoilers</span>
            )}
            {review.title && <h3>{review.title}</h3>}
            <p>{review.body}</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}

function diaryRows(rows: DatedEntry[], limit: number) {
  return rows.slice(0, limit).map(({ entry, date }) =>
    <DiaryRow key={entry.id} entry={entry} date={date} />
  );
}

function diarySections(months: Map<string, DatedEntry[]>, limit: number) {
  const sections = [];
  for (const [month, rows] of months) {
    sections.push(
      <section key={month}>
        <h2>{month === "undated" ? "Undated watches" : diaryDateLabel(month, { month: "long", year: "numeric" })}</h2>
        <div>{diaryRows(rows, limit)}</div>
      </section>
    );
    limit -= rows.length;
    if (limit <= 0) break;
  }
  return sections;
}

function DiaryEntries(props: { rows: DatedEntry[] } | { months: Map<string, DatedEntry[]>; count: number }) {
  const id = useId();
  const [limit, setLimit] = useState(collectionPageSize);
  const total = "rows" in props ? props.rows.length : props.count;
  return <>
    <div id={id}>
      {"rows" in props ? diaryRows(props.rows, limit) : diarySections(props.months, limit)}
    </div>
    <ShowMore controls={id} label="Show more watches" limit={limit} total={total}
      onMore={() => setLimit(value => value + collectionPageSize)}/>
  </>;
}

type RemoteDiary = ReturnType<typeof useDiaryPage>;

export function DiaryViews({ entries }: { entries: DiaryEntry[] }) {
  const controls = useDiaryControls();
  return <DiaryContent entries={entries} controls={controls} />;
}

export function PagedDiary({ result }: { result: RemoteDiary }) {
  return <DiaryContent entries={result.page?.items ?? []} controls={result.controls} remote={result} />;
}

function DiaryContent({ entries, controls, remote }: {
  entries: DiaryEntry[]; controls: ReturnType<typeof useDiaryControls>; remote?: RemoteDiary;
}) {
  const {view, setView, query, setQuery, currentMonth, month, setMonth, selected, setSelected} = controls;
  const resultsId = useId();
  const dated = useMemo(() => entries.map(entry => ({entry, date: diaryDateKey(entry.watchedAt)}))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")), [entries]);
  const localQuery = remote ? '' : query;
  const { count: localCount, months, days } = useMemo(() => indexDiary(dated, localQuery), [dated, localQuery]);
  const count = remote?.page?.total ?? localCount;
  const selectedEntries = (selected ? days.get(selected) : months.get(month)) ?? [];
  const undated = months.get("undated");
  const more = remote?.moreError ? <ErrorState message={remote.moreError} retry={remote.loadMore}/>
    : remote && <ShowMore label="Show more watches" controls={resultsId} limit={entries.length} total={count}
        busy={remote.loadingMore} hasMore={!!remote.page?.nextCursor} onMore={remote.loadMore} />;
  const status = remote?.error ? <ErrorState message={remote.error} retry={remote.retry} />
    : remote?.loading ? <Loading layout="diary" label="Loading your diary…" /> : null;
  function listResults() {
    if (status) return status;
    if (!count) return <Empty title="No diary entries match">Try another title or note.</Empty>;
    if (!remote) return <DiaryEntries key={query} months={months} count={count} />;
    return <>{diarySections(months, entries.length)}{more}</>;
  }
  function calendarResults() {
    if (status) return status;
    if (remote && entries.length) return <>{diaryRows(dated, entries.length)}{more}</>;
    if (selectedEntries.length) return <DiaryEntries key={`${selected ?? month}:${query}`} rows={selectedEntries}/>;
    return <p className="fx-muted">{selected === 'undated' ? 'No undated watches match.' : selected
      ? "No watches logged on this date." : "No watches logged this month."}</p>;
  }
  function moveMonth(by: number) {
    setMonth(shiftDiaryMonth(month, by));
    setSelected(null);
  }
  const calendar = (
    <section className="fx-diary-calendar" aria-label="Watch calendar" aria-busy={remote?.calendar.loading}>
      <div className="fx-calendar-heading">
        <button
          className="fx-icon-button"
          aria-label="Previous month"
          onClick={() => moveMonth(-1)}
        >
          <ChevronLeft />
        </button>
        <h2 aria-live="polite">
          {diaryDateLabel(month, { month: "long", year: "numeric" })}
        </h2>
        <button
          className="fx-icon-button"
          aria-label="Next month"
          onClick={() => moveMonth(1)}
        >
          <ChevronRight />
        </button>
        <button
          className="fx-text-button"
          onClick={() => {
            setMonth(currentMonth);
            setSelected(null);
          }}
        >
          This month
        </button>
      </div>
      {remote?.calendar.error && !remote.error && <ErrorState message={remote.calendar.error} retry={remote.calendar.retry} />}
      <div className="fx-calendar-weekdays" aria-hidden="true">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="fx-calendar-days">
        {diaryCalendarDays(month).map((key, index) => {
          const summary = key && !remote?.error && !remote?.loading ? remote?.calendar.data?.get(key) : undefined;
          const posters = summary?.posters ?? (key && !remote ? (days.get(key) ?? []).slice(0, 3).map(row => row.entry.movie) : []);
          const watches = summary?.count ?? (key && !remote ? days.get(key)?.length ?? 0 : 0);
          return key ? (
            <button
              key={key}
              type="button"
              className={`fx-calendar-day ${watches ? "fx-has-watches" : ""}`}
              aria-pressed={view === 'calendar' && selected === key}
              aria-label={`${diaryDateLabel(key)}, ${watches} ${watches === 1 ? "watch" : "watches"}`}
              onClick={() => {
                setSelected(view === 'list' || selected !== key ? key : null);
                setView('calendar');
              }}
            >
              <span>{Number(key.slice(8))}</span>
              {watches > 0 && <span className="fx-calendar-artwork" data-count={posters.length}>
                <span className="fx-calendar-posters" data-count={posters.length} aria-hidden="true">
                  {posters.map((film, i) => <Poster key={i} film={film} />)}
                </span>
                <small>{watches > 1 ? `×${watches}` : ""}</small>
              </span>}
            </button>
          ) : (
            <span
              className="fx-calendar-blank"
              key={`blank-${index}`}
            />
          );
        })}
      </div>
    </section>
  );
  return (
    <div className="fx-diary">
      <div className="fx-diary-tools">
        <div className="fx-diary-view" role="group" aria-label="Diary view">
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List size={18} />
            List
          </button>
          <button
            type="button"
            aria-pressed={view === "calendar"}
            onClick={() => setView("calendar")}
          >
            <CalendarDays size={18} />
            Calendar
          </button>
        </div>
        <label className="fx-diary-search">
          <Search size={18} aria-hidden="true" />
          <span className="fx-sr-only">Search your diary</span>
          <input
            type="search"
            maxLength={500}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your diary"
          />
        </label>
        <span className="fx-small fx-muted" role="status">
          {remote?.loading ? 'Loading…' : !remote?.error && `${count} ${count === 1 ? 'entry' : 'entries'}`}
        </span>
      </div>
      {view === "list" ? (
        <div className="fx-diary-overview">
          <div className="fx-diary-list" id={resultsId}>{listResults()}</div>
          {calendar}
        </div>
      ) : (
        <>
          <div className="fx-diary-calendar-layout">
            {calendar}
            <section className="fx-calendar-selection" id={resultsId}>
              <div className="fx-section-head">
                <h2>
                  {selected === 'undated' ? 'Undated watches' : selected
                    ? diaryDateLabel(selected, {
                        day: "numeric",
                        month: "long",
                      })
                    : "This month’s watches"}
                </h2>
                {selected && (
                  <button
                    className="fx-text-button"
                    onClick={() => setSelected(null)}
                  >
                    Show month
                  </button>
                )}
              </div>
              {calendarResults()}
            </section>
          </div>
          {remote?.hasUndated && selected !== 'undated' && (
            <button className="fx-button fx-diary-undated" type="button" onClick={() => setSelected('undated')}>Show undated watches</button>
          )}
          {!remote && undated && (
            <section className="fx-diary-undated">
              <h2>Undated watches</h2>
              <p className="fx-small fx-muted">
                These entries don’t have a watch date yet.
              </p>
              <DiaryEntries key={query} rows={undated}/>
            </section>
          )}
        </>
      )}
    </div>
  );
}
