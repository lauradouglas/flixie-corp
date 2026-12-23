import {createContext} from 'react';
import {ApiError, SessionChanged} from './api';
import {useLoad} from './hooks';
import type {Activity, ContinuedShow, DiaryEntry, Film, JsonObject, Plan} from './models';

interface HomeFeed<T> {
  snapshot?: {key: string; data: T; savedAt: number};
  freshFor: number;
}

const feed = <T>(freshFor = 0): HomeFeed<T> => ({freshFor});
// The weekly chart can change at any time. Skip repeat reads on quick
// returns, then recheck on the next visit while the last result is visible.
const featuredFreshMs = 15 * 60 * 1000;

// The signed-in app owns one result per section across route changes.
export function createHomeCache() {
  return {
    soon: feed<Film[]>(),
    diary: feed<DiaryEntry[]>(),
    shows: feed<ContinuedShow[]>(),
    progress: feed<JsonObject>(),
    friends: feed<Activity[]>(),
    plans: feed<Plan[]>(),
    trending: feed<Film[]>(featuredFreshMs),
    selected: undefined as Film | undefined,
    ticket: feed<Film | null>(featuredFreshMs),
    artwork: Array.from({length: 3}, () => feed<Film | null>(featuredFreshMs)),
  };
}

export const HomeCache = createContext<ReturnType<typeof createHomeCache> | null>(null);

export function useHomeFeed<T>(
  slot: HomeFeed<T> | undefined,
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  revision = 0,
) {
  const previous = slot?.snapshot?.key === key ? slot.snapshot : undefined;
  const result = useLoad(`${key}:${revision}`, async signal => {
    // Retry an empty chart on the next visit while showing the saved-film fallback.
    if (slot && previous && slot.freshFor > 0) {
      const age = Date.now() - previous.savedAt;
      if (age >= 0 && age < slot.freshFor &&
        !(Array.isArray(previous.data) && !previous.data.length)) return previous.data;
    }
    try {
      const data = await load(signal);
      // An abandoned visit must never overwrite a newer visit's response.
      if (slot && !signal.aborted) slot.snapshot = {key, data, savedAt: Date.now()};
      return data;
    } catch (error) {
      if (signal.aborted || !previous) throw error;
      if (error instanceof SessionChanged || (error instanceof ApiError && [401, 403, 404].includes(error.status))) {
        if (slot) slot.snapshot = undefined;
        throw error;
      }
      // Keep the last good result on a transient failure. Its age stays intact.
      return previous.data;
    }
  });
  return result.loading && previous
    ? {...result, data: previous.data, loading: false}
    : result;
}
