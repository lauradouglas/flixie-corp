import type { FlixiePick } from './flixiePicks';

export interface ReleaseDrop { date: string; first?: number; last?: number }
export interface ReleaseShow {
  showId: number;
  season: number;
  pattern: 'Weekly' | 'All at once' | 'In batches';
  provider: string;
  complete: boolean;
  backdrop: string;
  drops: ReleaseDrop[];
}
export interface ReleaseGuide { heading: string; heroShowId: number; shows: ReleaseShow[] }
export type ReminderMode = 'every' | 'premiere' | 'complete';
export type Reminder = { showId: number; mode: ReminderMode | 'existing'; id: string };

const validNumber = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
function validDrop(drop: ReleaseDrop, i: number, list: ReleaseDrop[]) {
  return drop && typeof drop.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(drop.date)
    && Number.isFinite(Date.parse(drop.date)) && new Date(drop.date).toISOString().slice(0,10) === drop.date
    && (!i || drop.date > list[i-1].date)
    && ((drop.first === undefined && drop.last === undefined) ||
      (validNumber(drop.first) && validNumber(drop.last) && drop.first <= drop.last));
}

// A stale snapshot, an older API or a partially edited article must still be readable.
export function releaseGuideFor(pick: FlixiePick) {
  const guide = pick.releaseGuide;
  if (!guide || typeof guide.heading !== 'string' || !Array.isArray(guide.shows) ||
      !guide.shows.length || guide.shows.length !== pick.films.length) return;
  const matches = guide.shows.every((s, i) => s && validNumber(s.showId)
    && pick.films[i].mediaKind === 'show' && pick.films[i].mediaId === s.showId
    && validNumber(s.season) && typeof s.provider === 'string' && typeof s.complete === 'boolean'
    && ['Weekly','All at once','In batches'].includes(s.pattern)
    && typeof s.backdrop === 'string' && /^\/[a-zA-Z0-9_-]+\.jpg$/.test(s.backdrop)
    && Array.isArray(s.drops) && s.drops.length > 0 && s.drops.every(validDrop)
    && (!s.complete || validNumber(s.drops.at(-1)?.last)));
  if (matches) return guide;
}

export const ukToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' });
export const shortDate = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekday = (day: string) =>
  new Date(day).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

export function reminderChoices(show: ReleaseShow, today: string) {
  const choices: { mode: ReminderMode; title: string; detail: string }[] = [];
  const future = show.drops.filter(d => d.date > today);
  if (!future.length) return choices;
  const first = show.drops[0], last = future[future.length - 1];
  const day = weekday(first.date);
  if (show.drops.length === 1) {
    return [{mode: 'every' as const, title: 'On release day',
      detail: day + ' ' + shortDate(first.date) + (first.last ? ' · All ' + first.last + ' episodes' : '')}];
  }
  const range = future.length === 1 ? shortDate(last.date)
    : shortDate(future[0].date) + ' to ' + shortDate(last.date);
  choices.push({ mode: 'every', title: show.pattern === 'Weekly' ? 'Every ' + day : 'Every release day',
    detail: future.length + (future.length === 1 ? ' alert' : ' alerts') + ' · ' + range +
      (show.complete ? '' : ' · Confirmed dates only') });
  if (first.date > today)
    choices.push({ mode: 'premiere', title: 'Premiere only', detail: day + ' ' + shortDate(first.date) });
  if (show.complete)
    choices.push({ mode: 'complete', title: 'When it’s all out',
      detail: weekday(last.date) + ' ' + shortDate(last.date) + ' · All ' + last.last + ' episodes' });
  return choices;
}
