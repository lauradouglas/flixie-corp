import type {CatalogueResult} from './catalogueSearch';
import {createContext} from 'react';
import {ApiError, SessionChanged, trendingMovieLimit, type PlanPage} from './api';
import {useLoad} from './hooks';
import type {Activity, ContinuedShow, DiaryEntry, Film, Person, Plan} from './models';
import type {FriendRequest} from './social';
import type {WatchedPage} from './watchedLibrary';
import type {DiaryPageData} from './diaryPage';
import type {FriendOpinion} from './titleDetails';
import type {WatchlistPosition} from './watchlistPosition';

interface MemberFeed<T> {
  snapshot?: {key: string; data: T; savedAt: number};
  freshFor: number;
}

export const feed = <T>(freshFor = 0): MemberFeed<T> => ({freshFor});
// The weekly chart can change at any time. Skip repeat reads on quick
// returns, then recheck on the next visit while the last result is visible.
const featuredFreshMs = 15 * 60 * 1000;

// The signed-in app owns one result per section across route changes.
export function createMemberCache() {
  return {
    // Full lists stay independent of the smaller Diary and Friends previews.
    visits: feed<DiaryEntry[]>(),
    entries: feed<DiaryPageData | DiaryEntry[]>(),
    activity: feed<Activity[]>(),
    connections: feed<{friends: Person[]; requests: FriendRequest[]}>(),
    watched: feed<WatchedPage>(),
    recentTitles: new Map<string, CatalogueResult>(),
    watchlistPositions: new Map<string, WatchlistPosition>(),
    soon: feed<Film[]>(),
    diary: feed<DiaryEntry[]>(),
    shows: feed<ContinuedShow[]>(),
    friends: feed<Activity[]>(),
    plans: feed<Plan[]>(),
    activePlans: feed<Plan[] | PlanPage>(),
    trending: feed<Film[]>(featuredFreshMs),
    cinema: feed<Film[]>(featuredFreshMs),
    selected: undefined as Film | undefined,
    ticket: feed<Film | null>(featuredFreshMs),
    artwork: Array.from({length: trendingMovieLimit}, () => feed<Film | null>(featuredFreshMs)),
    trendingFriends: Array.from({length: trendingMovieLimit}, () => feed<FriendOpinion[]>(60_000)),
  };
}

export const MemberCache = createContext<ReturnType<typeof createMemberCache> | null>(null);

export function accessLost(error: unknown) {
  return error instanceof SessionChanged || (error instanceof ApiError && [401, 403, 404].includes(error.status));
}

export function useMemberFeed<T>(
  slot: MemberFeed<T> | undefined,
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
      if (slot && !signal.aborted) {
        // A confirmed local change (e.g. removal) wins over an older read.
        if (slot.snapshot?.key === key && slot.snapshot !== previous) return slot.snapshot.data;
        slot.snapshot = {key, data, savedAt: Date.now()};
      }
      return data;
    } catch (error) {
      if (slot && !signal.aborted && accessLost(error)) slot.snapshot = undefined;
      throw error;
    }
  });
  // A temporary failure leaves the last good list in place and keeps its age.
  // Callers that need a current answer (e.g. invitation links) can distinguish it.
  return previous && (result.loading || result.error)
    ? {...result, data: previous.data, error: '', loading: false, refreshing: result.loading, refreshError: result.error}
    : {...result, refreshing: false, refreshError: ''};
}
