import { ApiError, type FlixieApi } from './api';
import { object, text, type Account, type MediaKind } from './models';
import type { ImportRow } from './importFiles';
export type Match = { id: number; title: string; year?: number; mediaType: MediaKind };
export type Preview = ImportRow & {
  match?: Match;
  resolved?: boolean;
  skip?: boolean;
  done?: boolean;
  kept?: boolean;
  failed?: boolean;
};
export function importBody(r: Preview, commit: boolean, ratings: boolean, watchlist: boolean) {
  if (!commit) return { title: r.title, year: r.year, imdbId: r.imdbId, mediaType: r.mediaType };
  if (
    !r.match ||
    r.done ||
    r.skip ||
    r.match.mediaType !== r.mediaType ||
    !((ratings && r.rating) || (watchlist && r.watchlist))
  )
    throw Error('Check the selected titles.');
  return {
    id: r.match.id,
    mediaType: r.mediaType,
    rating: ratings ? r.rating : undefined,
    ratingDate: ratings ? r.ratingDate : undefined,
    watchlist: watchlist && r.watchlist,
  };
}
export async function transfer(
  api: FlixieApi,
  user: Account,
  rows: Preview[],
  commit: boolean,
  ratings: boolean,
  watchlist: boolean,
  progress: () => void,
  stopped: () => boolean,
) {
  const path = '/users/me/library-import/' + (commit ? 'commit' : 'resolve');
  let single = false;
  for (let i = 0; i < rows.length && !stopped(); ) {
    const group = rows.slice(i, i + (single ? 1 : 25)),
      batch = group.length > 1;
    const input = group.map((r) => importBody(r, commit, ratings, watchlist));
    api.assertIdentity(user.externalId);
    let raw: unknown;
    try {
      raw = await api.request(path + (batch ? '-batch' : ''), {
        method: 'POST',
        timeout: commit ? 90000 : 30000,
        body: { userId: user.id, ...(batch ? { rows: input } : input[0]) },
      });
    } catch (e) {
      if (batch && e instanceof ApiError && [404, 405].includes(e.status)) {
        single = true;
        continue;
      }
      throw e;
    }
    api.assertIdentity(user.externalId);
    const results = batch ? object(raw).results : [raw];
    if (!Array.isArray(results) || results.length !== group.length)
      throw Error('Couldn’t confirm this batch. Check before continuing.');
    group.forEach((r, j) => {
      const value = object(results[j]);
      if (commit) {
        const ok = (v: unknown) => v === 'added' || v === 'kept';
        r.done =
          (!(ratings && r.rating) || ok(value.rating)) &&
          (!(watchlist && r.watchlist) || ok(value.watchlist));
        r.failed = !r.done;
        r.kept = value.rating === 'kept' || value.watchlist === 'kept';
      } else {
        const match = object(value.match);
        r.resolved = 'match' in value;
        if (
          match.mediaType === r.mediaType &&
          Number.isSafeInteger(match.id) &&
          Number(match.id) > 0 &&
          text(match.title)
        )
          r.match = {
            id: Number(match.id),
            mediaType: r.mediaType,
            title: text(match.title),
            year: Number(match.year) || undefined,
          };
      }
    });
    i += group.length;
    progress();
  }
}
