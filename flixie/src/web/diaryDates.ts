import type { DiaryEntry } from "./models";
/** Watched dates are calendar dates. Do not shift them into the viewer's timezone. */
export function diaryDateKey(value: string | null): string | null {
  const key = value
    ?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/)?.[0]
    ?.slice(0, 10);
  if (!key) return null;
  const date = new Date(`${key}T12:00:00Z`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === key
    ? key
    : null;
}
export interface DatedEntry { entry: DiaryEntry; date: string | null }

/** Index the complete search result, independent of which rows are visible. */
export function indexDiary(rows: DatedEntry[], query: string) {
  const needle = query.trim().toLocaleLowerCase();
  let count = 0;
  const months = new Map<string, DatedEntry[]>(), days = new Map<string, DatedEntry[]>();
  for (const row of rows) {
    const {entry, date} = row;
    if (needle) {
      const review = entry.review?.containsSpoilers ? "" : entry.review?.title ?? "";
      if (!`${entry.movie.title} ${entry.notes} ${review}`.toLocaleLowerCase().includes(needle)) continue;
    }
    count++;
    const month = date?.slice(0, 7) ?? "undated";
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push(row);
    if (date) {
      if (!days.has(date)) days.set(date, []);
      days.get(date)!.push(row);
    }
  }
  return { count, months, days };
}

export function diaryMonthEntries(
  entries: readonly DiaryEntry[],
  month: string,
) {
  return entries.filter((entry) =>
    diaryDateKey(entry.watchedAt)?.startsWith(month),
  );
}
export function diaryCalendarDays(month: string): (string | null)[] {
  const [year, m] = month.split("-").map(Number);
  const offset = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) =>
    i < offset || i >= offset + count
      ? null
      : `${month}-${String(i - offset + 1).padStart(2, "0")}`,
  );
}
export function shiftDiaryMonth(month: string, by: number) {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
}
export function diaryDateLabel(
  key: string,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    year: "numeric",
  },
) {
  return new Date(
    `${key.length === 7 ? key + "-01" : key}T12:00:00Z`,
  ).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

/** Walk calendar days at UTC noon, including weeks that span DST or New Year. */
export function diaryWeek(date: string, offset = 0) {
  const start = new Date(date + 'T12:00:00Z');
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay()+6)%7 + 7*offset);
  return Array.from({length:7},(_,i)=>new Date(start.getTime()+i*86400000).toISOString().slice(0,10));
}

export function diaryWeekLabel([first,,,,,,last]:string[]) {
  const start = diaryDateLabel(first,{day:'numeric',month:first.slice(0,7)===last.slice(0,7)?undefined:'short',year:first.slice(0,4)===last.slice(0,4)?undefined:'numeric'});
  return start+' – '+diaryDateLabel(last,{day:'numeric',month:'short',year:'numeric'});
}
