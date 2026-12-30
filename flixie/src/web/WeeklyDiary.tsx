import { useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Eye, List, MessageSquare, Search } from 'lucide-react';
import { Avatar, Empty, Link, Poster, Sheet } from './components';
import type { DiaryEntry } from './models';
import { profilePath, titlePath } from './routing';
import { localCalendarDay } from './watchPlanCreation';
import {
  diaryWeek,
  diaryWeekLabel,
  diaryCalendarDays,
  diaryDateKey,
  diaryDateLabel,
  diaryMonthEntries,
  shiftDiaryMonth,
} from './diaryDates';

export function DiaryRow({
  entry,
  rewatch,
  onEdit,
  onDate,
}: {
  entry: DiaryEntry;
  onDate?: (date: string) => void;
  rewatch?: boolean;
  onEdit?: (entry: DiaryEntry) => void;
}) {
  const [reading, setReading] = useState(false);
  const key = diaryDateKey(entry.watchedAt);
  return (
    <>
      <article className="fx-diary-entry">
        <div className="fx-diary-date">
          {key ? (
            <time dateTime={key}>
              <strong>{Number(key.slice(8))}</strong>
              <span>{diaryDateLabel(key, onEdit ? { weekday: 'short' } : { month: 'short' })}</span>
            </time>
          ) : (
            <span>Undated</span>
          )}
        </div>
        <Link to={titlePath(entry.movie.id, entry.movie.kind)} className="fx-poster-button">
          <Poster film={entry.movie} />
        </Link>
        <div className="fx-diary-copy">
          <div className="fx-diary-title">
            <h3>
              <Link to={titlePath(entry.movie.id, entry.movie.kind)}>{entry.movie.title}</Link>
            </h3>
            {entry.rating !== null && (
              <span className="fx-score" aria-label={`${entry.rating} out of 10`}>
                {entry.rating}
                <small>/10</small>
              </span>
            )}
          </div>
          {onDate && key && (
            <button type="button" className="fx-text-button" onClick={() => onDate(key)}>
              {diaryDateLabel(key)}
            </button>
          )}
          {onEdit && (
            <div className="fx-memory-meta">
              <span>{entry.episode || (rewatch ? 'Film · Rewatch' : 'Film')}</span>
              {entry.movie.kind === 'movie' && (
                <button
                  className="fx-text-button"
                  onClick={() => onEdit(entry)}
                  aria-label={`Edit ${entry.movie.title}`}
                >
                  Edit
                </button>
              )}
            </div>
          )}
          {onEdit && (entry.companions?.length || entry.externalCompanion) ? (
            <div className="fx-diary-people">
              With{' '}
              {entry.companions?.map((p) => (
                <Link key={p.id} to={profilePath(p.id)}>
                  <Avatar person={p} small />
                  {p.username}
                </Link>
              ))}
              {entry.externalCompanion && <span>{entry.externalCompanion}</span>}
            </div>
          ) : null}
          {entry.notes && <p className="fx-diary-note">{entry.notes}</p>}
          {entry.watchedAtCinema && <p className="fx-small fx-muted">At the cinema</p>}
          {entry.review && (
            <button type="button" className="fx-text-button fx-diary-read" onClick={() => setReading(true)}>
              <MessageSquare size={16} aria-hidden="true" />
              Read your review
              {entry.review.containsSpoilers && <span className="fx-spoiler-label">Spoilers</span>}
            </button>
          )}
        </div>
      </article>
      {reading && <ReviewReader entry={entry} onClose={() => setReading(false)} />}
    </>
  );
}
import { ReviewReader } from './Diary';
export function DiaryViews({
  entries,
  onEdit,
  onLog,
  initialMonth,
  initialWeek,
  onWeekChange,
}: {
  initialWeek?: string;
  onWeekChange?: (week?: string) => void;
  entries: DiaryEntry[];
  initialMonth?: string;
  onEdit?: (entry: DiaryEntry) => void;
  onLog?: (date?: string) => void;
}) {
  const [year, setYear] = useState<number | null>(null),
    [undated, setUndated] = useState(false),
    [searching, setSearching] = useState(false),
    [limit, setLimit] = useState(40);
  const ordered = useMemo(
    () =>
      [...entries].sort(
        (a, b) => (b.watchedAt || '').localeCompare(a.watchedAt || '') || b.id.localeCompare(a.id),
      ),
    [entries],
  );
  const rewatches = useMemo(() => {
    const seen = new Set<number>(),
      result = new Set<string>();
    for (const entry of [...ordered].reverse()) {
      if (entry.movie.kind !== 'movie' || !diaryDateKey(entry.watchedAt)) continue;
      if (seen.has(entry.movie.id)) result.add(entry.id);
      seen.add(entry.movie.id);
    }
    return result;
  }, [ordered]);
  const [view, setView] = useState<'list' | 'calendar' | 'week'>(initialWeek ? 'week' : 'list');
  const [query, setQuery] = useState('');
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(initialWeek?.slice(0, 7) || initialMonth || diaryDateKey(ordered.find(e=>diaryDateKey(e.watchedAt))?.watchedAt ?? null)?.slice(0,7) || currentMonth),
    [anchor, setAnchor] = useState(initialWeek || localCalendarDay(today)),
    [jump, setJump] = useState(false),
    [jumpDate, setJumpDate] = useState(''),
    [selected, setSelected] = useState<string | null>(null);
  const filtered = useMemo(
    () =>
      ordered.filter((entry) =>
        `${entry.movie.title} ${entry.notes} ${entry.review?.containsSpoilers ? '' : (entry.review?.title ?? '')}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
      ),
    [ordered, query],
  );
  const groups = new Map<string, number>();
  for (const entry of ordered) {
    const k = diaryDateKey(entry.watchedAt)?.slice(0, 7) ?? 'undated';
    groups.set(k, (groups.get(k) ?? 0) + 1);
  }
  const monthEntries = diaryMonthEntries(ordered, month);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const weekly = view === 'week';
  const week = diaryWeek(anchor);
  const periodEntries = weekly
    ? ordered.filter((e) => week.includes(diaryDateKey(e.watchedAt) || ''))
    : monthEntries;
  const normal = !query.trim() && !undated;
  const shown = query.trim()
    ? filtered
    : undated
      ? ordered.filter((e) => !diaryDateKey(e.watchedAt))
      : selected
        ? periodEntries.filter((e) => diaryDateKey(e.watchedAt) === selected)
        : periodEntries;
  const films = shown.filter((e) => e.movie.kind === 'movie').length,
    episodes = shown.length - films,
    repeats = shown.filter((e) => rewatches.has(e.id)).length;
  function move(target: string) {
    setMonth(target);
    setSelected(null);
    setLimit(40);
    setUndated(false);
    setQuery('');
  }
  function moveMonth(by: number) {
    move(shiftDiaryMonth(month, by));
  }
  function goWeek(date: string) {
    move(date.slice(0, 7));
    setAnchor(date);
    setView('week');
    onWeekChange?.(date);
  }
  function monthView(next: 'list' | 'calendar') {
    if (weekly) move((selected || anchor).slice(0, 7));
    setView(next);
    onWeekChange?.(undefined);
  }
  const heading = weekly ? (
    <div className="fx-calendar-heading fx-week-heading">
      <button
        className="fx-icon-button"
        aria-label="Previous week"
        onClick={() => goWeek(diaryWeek(anchor, -1)[0])}
      >
        <ChevronLeft />
      </button>
      <h2 aria-live="polite">
        <button
          type="button"
          aria-label="Jump to date"
          onClick={() => {
            setJumpDate(selected || anchor);
            setJump(true);
          }}
        >
          {diaryWeekLabel(week)}
        </button>
      </h2>
      <button className="fx-icon-button" aria-label="Next week" onClick={() => goWeek(diaryWeek(anchor, 1)[0])}>
        <ChevronRight />
      </button>
      <button className="fx-text-button" onClick={() => goWeek(localCalendarDay())}>
        This week
      </button>
    </div>
  ) : (
    <div className="fx-calendar-heading">
      <button className="fx-icon-button" aria-label="Previous month" onClick={() => moveMonth(-1)}>
        <ChevronLeft />
      </button>
      <h2 aria-live="polite">
        <button type="button" aria-label="Jump to month" onClick={() => setYear(Number(month.slice(0, 4)))}>
          {diaryDateLabel(month, { month: 'long', year: 'numeric' })}
        </button>
      </h2>
      <button className="fx-icon-button" aria-label="Next month" onClick={() => moveMonth(1)}>
        <ChevronRight />
      </button>
      <button
        className="fx-text-button"
        onClick={() => {
          setMonth(currentMonth);
          setSelected(null);
        }}
      >
        Today
      </button>
    </div>
  );
  const calendar = (
    <section className="fx-diary-calendar" aria-label={weekly ? 'Week of watches' : 'Watch calendar'}>
      <div className="fx-calendar-weekdays" aria-hidden="true">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="fx-calendar-days">
        {(weekly ? week : diaryCalendarDays(month)).map((key, index) => {
          const watches = key ? periodEntries.filter((entry) => diaryDateKey(entry.watchedAt) === key) : [];
          return key ? (
            <button
              key={key}
              type="button"
              className={`fx-calendar-day ${watches.length ? 'fx-has-watches' : ''}`}
              aria-pressed={selected === key}
              aria-label={`${diaryDateLabel(key)}, ${watches.length} ${watches.length === 1 ? 'watch' : 'watches'}`}
              onClick={() => {
                setSelected(selected !== key ? key : null);
                if (!weekly) setView('list');
              }}
            >
              <span>{Number(key.slice(8))}</span>
              {watches.length > 0 && (
                <span className="fx-calendar-artwork" data-count={Math.min(watches.length, 3)}>
                  <span
                    className="fx-calendar-posters"
                    data-count={Math.min(watches.length, 3)}
                    aria-hidden="true"
                  >
                    {watches.slice(0, 3).map((entry) => (
                      <Poster key={entry.id} film={entry.movie} />
                    ))}
                  </span>
                  <small>{watches.length > 1 ? `×${watches.length}` : ''}</small>
                </span>
              )}
            </button>
          ) : (
            <span className="fx-calendar-blank" key={`blank-${index}`} />
          );
        })}
      </div>
    </section>
  );
  return (
    <div className="fx-diary fx-monthly">
      <div className="fx-month-bar">
        {normal ? heading : <h2>{undated ? 'Without a date' : 'Search results'}</h2>}
        <div className="fx-month-actions">
          <button
            type="button"
            className="fx-icon-button"
            aria-label="Search diary"
            aria-expanded={searching}
            onClick={() => {
              setSearching(!searching);
              setQuery('');
              setUndated(false);
              setSelected(null);
            }}
          >
            <Search size={19} />
          </button>
          {onLog && (
            <button
              className="fx-button fx-primary"
              onClick={() =>
                onLog(
                  selected ||
                    (weekly
                      ? week.includes(localCalendarDay())
                        ? undefined
                        : week[0]
                      : month === currentMonth
                        ? undefined
                        : month + '-01'),
                )
              }
            >
              + Log
            </button>
          )}
        </div>
      </div>
      {searching && (
        <label className="fx-diary-search">
          <Search size={18} />
          <input
            type="search"
            autoFocus
            placeholder="Search all titles and notes"
            aria-label="Search all titles and notes"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(40);
            }}
          />
        </label>
      )}
      <p className="fx-muted" aria-live="polite">
        {films} film{films !== 1 ? 's' : ''} · {episodes} episode{episodes !== 1 ? 's' : ''} · {repeats} rewatch
        {repeats !== 1 ? 'es' : ''}
      </p>
      {normal && (
        <div className="fx-diary-view" role="group" aria-label="Diary view">
          <button type="button" className="fx-wide-mode" aria-pressed={!weekly} onClick={() => monthView('list')}>
            Month
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => monthView('list')}>
            <List size={18} />
            List
          </button>
          <button type="button" aria-pressed={view === 'calendar'} onClick={() => monthView('calendar')}>
            <CalendarDays size={18} />
            Calendar
          </button>
          <button
            type="button"
            aria-pressed={weekly}
            onClick={() => {
              if (!weekly) goWeek(selected || (month === currentMonth ? localCalendarDay() : month + '-01'));
            }}
          >
            Week
          </button>
        </div>
      )}
      <div
        className="fx-month-grid"
        data-view={normal ? view : 'results'}
        data-selection={!!selected}
        onTouchStart={(e) => {
          const t = e.touches[0];
          swipe.current = weekly && normal && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchCancel={() => {
          swipe.current = null;
        }}
        onTouchEnd={(e) => {
          const start = swipe.current,
            t = e.changedTouches[0];
          swipe.current = null;
          if (!start || !weekly || !normal || !t || e.touches.length) return;
          const dx = t.clientX - start.x;
          if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(t.clientY - start.y) * 1.5)
            goWeek(diaryWeek(anchor, dx < 0 ? 1 : -1)[0]);
        }}
      >
        {normal && calendar}
        <section className="fx-calendar-selection">
          {selected && (
            <div className="fx-month-bar">
              <h3>{diaryDateLabel(selected)}</h3>
              <button type="button" className="fx-text-button" onClick={() => move(month)}>
                Show whole {weekly ? 'week' : 'month'}
              </button>
            </div>
          )}
          {!shown.length ? (
            <Empty title={query.trim() ? 'No matching watches' : entries.length ? 'No watches here yet' : 'Your first film night'}>
              {entries.length
                ? weekly
                  ? 'Try another week or search your diary.'
                  : 'Try another month or search your diary.'
                : 'Log your first film to start your diary.'}
            </Empty>
          ) : (
            shown.slice(0, limit).map((entry) => (
              <DiaryRow
                key={entry.id}
                entry={entry}
                rewatch={rewatches.has(entry.id)}
                onEdit={onEdit}
                onDate={
                  query.trim()
                    ? (date) => {
                        if (weekly) goWeek(date);
                        else move(date.slice(0, 7));
                        setSearching(false);
                        setSelected(date);
                        if (!weekly) setView('list');
                      }
                    : undefined
                }
              />
            ))
          )}
          {shown.length > limit && (
            <button className="fx-button" onClick={() => setLimit(limit + 40)}>
              Show more
            </button>
          )}
        </section>
      </div>
      {groups.has('undated') && !query.trim() && (
        <button
          className="fx-text-button"
          onClick={() => {
            setSelected(null);
            setUndated(!undated);
            setSearching(false);
          }}
        >
          {undated ? 'Back to month' : `Without a date (${groups.get('undated')})`}
        </button>
      )}
      {jump && (
        <Sheet title="Jump to date" onClose={() => setJump(false)}>
          <form
            className="fx-memory-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (diaryDateKey(jumpDate)) {
                goWeek(jumpDate);
                setSelected(jumpDate);
                setJump(false);
              }
            }}
          >
            <label>
              Watch date
              <input
                type="date"
                required
                value={jumpDate}
                min="1000-01-01"
                max="9999-12-31"
                onChange={(e) => setJumpDate(e.target.value)}
              />
            </label>
            <button className="fx-button fx-primary">Show date</button>
          </form>
        </Sheet>
      )}
      {year !== null && (
        <Sheet title="Jump to month" onClose={() => setYear(null)}>
          <div className="fx-month-bar">
            <button
              className="fx-icon-button"
              aria-label="Previous year"
              disabled={year <= 1000}
              onClick={() => setYear(year - 1)}
            >
              <ChevronLeft />
            </button>
            <h3>{year}</h3>
            <button
              className="fx-icon-button"
              aria-label="Next year"
              disabled={year >= 9999}
              onClick={() => setYear(year + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="fx-month-picker">
            {Array.from({ length: 12 }, (_, i) => {
              const key = `${year}-${String(i + 1).padStart(2, '0')}`;
              return (
                <button
                  className="fx-button"
                  key={key}
                  aria-pressed={month === key}
                  onClick={() => {
                    move(key);
                    setYear(null);
                  }}
                >
                  {diaryDateLabel(key, { month: 'short' })}
                  <small>{groups.get(key) || 0}</small>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </div>
  );
}
