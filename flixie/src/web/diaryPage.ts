import { diaryEntry, object, text, type DiaryEntry, type Film } from './models';
import { diaryDateKey } from './diaryDates';

export const diaryPageSize = 24;
/** The scope is "list", "undated", a calendar month, or one calendar date. */
export type DiaryFilters = { uid: string; query: string; scope: string };
export type DiaryPageData = { items: DiaryEntry[]; total: number; undated: number; nextCursor: string | null };
export type DiaryCalendarDay = { count: number; posters: Pick<Film, 'title' | 'posterPath'>[] };

export function diaryParams({ query, scope }: DiaryFilters, cursor?: string) {
  const params = new URLSearchParams({ page: 'true', limit: String(diaryPageSize) });
  if (query) params.set('q', query);
  if (scope === 'undated') params.set('undated', 'true');
  else if (scope !== 'list') {
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(scope)) throw invalid();
    params.set('month', scope.slice(0, 7));
    if (scope.length === 10) params.set('day', scope);
  }
  if (cursor) params.set('cursor', cursor);
  return params;
}

const invalid = () => new Error('Your diary could not be loaded. Please try again.');
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function parseDiaryPage(value: unknown, owner: string, scope: string, cursor?: string): DiaryPageData | DiaryEntry[] {
  // A server that predates paging returns an array. Keep filtering that snapshot locally.
  const legacy = Array.isArray(value);
  const page = object(value);
  const rows = legacy ? value : page.items;
  const next = page.nextCursor;
  if (!Array.isArray(rows) || (legacy && cursor) || (!legacy && (
    page.userId !== owner || page.scope !== scope || rows.length > diaryPageSize ||
    (!cursor && (!count(page.total) || !count(page.undated) || page.undated > page.total)) ||
    (next !== null && (typeof next !== 'string' || !next || next === cursor || !rows.length))
  ))) throw invalid();
  const entries = new Map<string, DiaryEntry>();
  for (const raw of rows) {
    const row = object(raw);
    if (row.userId !== owner || !text(row.id)) throw invalid();
    if (row.removed === true) continue;
    const entry = diaryEntry(row);
    if (row.movieId !== undefined && row.movieId !== entry.movie.id) throw invalid();
    const date = diaryDateKey(entry.watchedAt);
    if (!legacy && scope !== 'list' && (scope === 'undated' ? entry.watchedAt !== null : !date?.startsWith(scope))) throw invalid();
    entries.set(entry.id, entry);
  }
  const items = [...entries.values()];
  if (legacy) return items;
  return { items, total: count(page.total) ? page.total : items.length, undated: count(page.undated) ? page.undated : 0,
    nextCursor: typeof next === 'string' ? next : null };
}

export function parseDiaryCalendar(value: unknown, owner: string, month: string) {
  const raw = object(value);
  if (raw.userId !== owner || raw.month !== month || !Array.isArray(raw.days) || raw.days.length > 93) throw invalid();
  const days = new Map<string, DiaryCalendarDay>();
  for (const item of raw.days) {
    const row = object(item), date = text(row.date);
    if (!date.startsWith(month + '-') || diaryDateKey(date) !== date || !count(row.count) || !row.count || !text(row.title)) throw invalid();
    const day = days.get(date) ?? {count: row.count, posters: []};
    if (day.count !== row.count || day.posters.length >= Math.min(day.count, 3)) throw invalid();
    day.posters.push({ title: text(row.title), posterPath: text(row.posterPath) });
    days.set(date, day);
  }
  return days;
}
