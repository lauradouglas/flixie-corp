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
import { Empty, Link, Poster, Sheet } from "./components";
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

export function DiaryViews({ entries }: { entries: DiaryEntry[] }) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const [query, setQuery] = useState("");
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(currentMonth),
    [selected, setSelected] = useState<string | null>(null);
  const dated = useMemo(() => entries.map(entry => ({entry, date: diaryDateKey(entry.watchedAt)}))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")), [entries]);
  const { count, months, days } = useMemo(() => indexDiary(dated, query), [dated, query]);
  const selectedEntries = (selected ? days.get(selected) : months.get(month)) ?? [];
  const undated = months.get("undated");
  function moveMonth(by: number) {
    setMonth(shiftDiaryMonth(month, by));
    setSelected(null);
  }
  const calendar = (
    <section className="fx-diary-calendar" aria-label="Watch calendar">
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
      <div className="fx-calendar-weekdays" aria-hidden="true">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="fx-calendar-days">
        {diaryCalendarDays(month).map((key, index) => {
          const watches = key ? days.get(key) ?? [] : [];
          return key ? (
            <button
              key={key}
              type="button"
              className={`fx-calendar-day ${watches.length ? "fx-has-watches" : ""}`}
              aria-pressed={view === 'calendar' && selected === key}
              aria-label={`${diaryDateLabel(key)}, ${watches.length} ${watches.length === 1 ? "watch" : "watches"}`}
              onClick={() => {
                setSelected(view === 'list' || selected !== key ? key : null);
                setView('calendar');
              }}
            >
              <span>{Number(key.slice(8))}</span>
              {watches.length > 0 && <span className="fx-calendar-artwork" data-count={Math.min(watches.length, 3)}>
                <span className="fx-calendar-posters" data-count={Math.min(watches.length, 3)} aria-hidden="true">
                  {watches.slice(0, 3).map(({entry}) => <Poster key={entry.id} film={entry.movie} />)}
                </span>
                <small>{watches.length > 1 ? `×${watches.length}` : ""}</small>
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
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your diary"
          />
        </label>
        <span className="fx-small fx-muted" role="status">
          {count} {count === 1 ? "entry" : "entries"}
        </span>
      </div>
      {view === "list" ? (
        <div className="fx-diary-overview">
        <div className="fx-diary-list">
          {count ? <DiaryEntries key={query} months={months} count={count} /> : (
            <Empty title="No diary entries match">
              Try another title or note.
            </Empty>
          )}
        </div>
        {calendar}
        </div>
      ) : (
        <>
          <div className="fx-diary-calendar-layout">
            {calendar}
            <section className="fx-calendar-selection">
              <div className="fx-section-head">
                <h2>
                  {selected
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
              {selectedEntries.length ? (
                <DiaryEntries key={`${selected ?? month}:${query}`} rows={selectedEntries}/>
              ) : (
                <p className="fx-muted">
                  {selected
                    ? "No watches logged on this date."
                    : "No watches logged this month."}
                </p>
              )}
            </section>
          </div>
          {undated && (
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
