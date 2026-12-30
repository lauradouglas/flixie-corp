import { object, list, text } from './models';
import type { FlixieApi } from './api';

type Candidate = { showId: number; season: number; time: number };
const localKey = (owner: string) => 'flixie:season:v1:' + owner;
const pair = (c: Candidate) => c.showId + ':' + c.season;
function preferences(owner: string) {
  try {
    const data = object(JSON.parse(window.localStorage.getItem(localKey(owner)) || '{}'));
    const dismissed = list(data.dismissed)
      .map((v) => text(v))
      .filter((k) => /^\d+:\d+$/.test(k))
      .slice(-128);
    const raw = object(data.pending),
      showId = Number(raw.showId),
      season = Number(raw.season),
      time = Number(raw.time);
    const candidate = { showId, season, time },
      age = Date.now() - time;
    const pending =
      Number.isSafeInteger(showId) &&
      showId > 0 &&
      Number.isSafeInteger(season) &&
      season > 0 &&
      age >= 0 &&
      age < 14 * 86400000 &&
      !dismissed.includes(pair(candidate))
        ? candidate
        : null;
    return { pending, dismissed };
  } catch {
    return { pending: null, dismissed: [] as string[] };
  }
}
export function updateReminder(
  owner: string,
  showId: number,
  season: number,
  action: 'check' | 'remove' | 'dismiss',
) {
  if (!owner || season <= 0) return;
  const state = preferences(owner),
    candidate = { showId, season, time: Date.now() },
    id = pair(candidate);
  if (action === 'check') {
    if (state.dismissed.includes(id)) return;
    state.pending = candidate;
  } else {
    if (state.pending && pair(state.pending) === id) state.pending = null;
    if (action === 'dismiss') state.dismissed = [...new Set([...state.dismissed, id])].slice(-128);
  }
  // The optional reminder must never change the outcome of a successful episode write.
  try {
    window.localStorage.setItem(localKey(owner), JSON.stringify(state));
  } catch {}
}
export async function eligibleSeason(api: FlixieApi, owner: string, signal: AbortSignal) {
  const candidate = preferences(owner).pending;
  if (!candidate) return null;
  const { showId, season } = candidate;
  const raw = object(
    await api.request('/shows/' + showId + '/season-ratings/' + season + '/reminder', { signal }),
  );
  const latest = preferences(owner).pending;
  if (
    signal.aborted ||
    !latest ||
    pair(latest) !== pair(candidate) ||
    latest.time !== candidate.time ||
    raw.showId !== showId ||
    raw.seasonNumber !== season
  )
    return null;
  if (raw.eligible === false) updateReminder(owner, showId, season, 'remove');
  return raw.eligible === true && text(raw.showTitle) ? { showId, season, title: text(raw.showTitle) } : null;
}
