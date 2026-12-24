import type { FriendOpinion } from './titleDetails';

export interface FriendGroup {
  label: string;
  friends: FriendOpinion[];
}

export function movieFriendGroups(friends: FriendOpinion[]) {
  const rated = friends.filter(f => f.rating !== null);
  const unrated = friends.filter(f => f.rating === null);
  const scores = [...new Set(rated.map(f => f.rating))].sort((a, b) => b - a);
  // Exact scores for clustered results. Keep a broad spread to three rows,
  // with unscored activity always separate from the numeric distribution.
  const ranges = scores.length > 3
    ? [[9, 10], [7, 8], [1, 6]]
    : scores.map(score => [score, score]);
  const ratings: FriendGroup[] = ranges.map(([low, high]) => ({
    label: (low === high ? String(low) : low + '–' + high) + '/10',
    friends: rated.filter(f => f.rating >= low && f.rating <= high),
  })).filter(row => row.friends.length);
  if (unrated.length) ratings.push({ label: 'Unrated', friends: unrated });

  const activity = [
    { key: 'recommend', label: 'Recommended', friends: friends.filter(f => f.recommends) },
    { key: 'favourite', label: 'Favourites', friends: friends.filter(f => f.favourite) },
    { key: 'rewatch', label: 'Rewatched', friends: friends.filter(f => f.watchCount > 1) },
    { key: 'watchlist', label: 'On watchlist', friends: friends.filter(f => f.onWatchlist) },
  ] as const;
  const watched = { key: 'watched', label: 'Watched', friends: friends.filter(f => f.watched) } as const;
  const active = activity.filter(row => row.friends.length);
  const filters = [
    { label: 'All friends', friends },
    ...activity, watched, { label: 'Rated', friends: rated }, ...ratings,
  ].filter(row => row.friends.length);
  return { activity: active.length ? active : [watched].filter(row => row.friends.length), ratings, filters };
}
