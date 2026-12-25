import {
  episodeProgress,
  type EpisodeProgress,
  imageUrl,
  list,
  number,
  object,
  person,
  text,
  type MediaKind,
  type Person,
} from "./models";
import { preferredPersonPortrait } from "./personPortraits";

export interface CastMember {
  id: number;
  name: string;
  character: string;
  portrait: string;
  order: number;
}
export interface TitlePhoto {
  id: string;
  path: string;
  kind: "still" | "poster";
  width: number | null;
  height: number | null;
}
export interface FriendOpinion {
  progress?: EpisodeProgress;
  person: Person;
  rating: number | null;
  watched: boolean;
  recommends: boolean;
  watchCount: number;
  onWatchlist: boolean;
  favourite: boolean;
}
export interface FriendOpinions {
  friends: FriendOpinion[];
  average: number | null;
  watchedCount: number;
  recommendedCount: number;
  ratedCount: number;
}

export function castMembers(value: unknown): CastMember[] {
  const raw = object(value),
    seen = new Set<number>();
  return list(raw.castMembers ?? raw.cast)
    .flatMap((value, index) => {
      const row = object(value),
        id = number(row.id),
        name = text(row.name);
      if (!id || !Number.isSafeInteger(id) || id < 1 || id > 2147483647 || !name || seen.has(id))
        return [];
      seen.add(id);
      return [
        {
          id,
          name,
          character: text(row.character),
          portrait: preferredPersonPortrait(id, text(row.profileImage, text(row.profile_path))),
          order: number(row.order) ?? index,
        },
      ];
    })
    .sort((a, b) => a.order - b.order);
}
export function titlePhotos(value: unknown): TitlePhoto[] {
  const row = object(value),
    seen = new Set<string>();
  return (["backdrops", "posters"] as const).flatMap((key) =>
    list(row[key]).flatMap((value) => {
      const image = object(value),
        path = text(image.imageUrl, text(image.file_path));
      if (!imageUrl(path) || seen.has(path)) return [];
      seen.add(path);
      return [
        {
          id: key + ":" + path,
          path,
          kind: key === "posters" ? ("poster" as const) : ("still" as const),
          width: number(image.width),
          height: number(image.height),
        },
      ];
    }),
  );
}
export function movieActivityOpinions(items: unknown[]): FriendOpinions | null {
  const rows = items.map(object).filter(row => !row.list);
  // Detail coalesces a null rating recommendation with the review's flag.
  // Only the original endpoint can tell whether a positive review wins here.
  if (rows.some(row => row.reviewed === true && row.recommended === true)) return null;
  const friends = rows.map(row => {
    const { id, username, avatar, profileBadges } = object(row.user);
    return {
      id, username, avatar, profileBadges, rating: row.rating, recommends: row.recommended,
      watched: row.watched, watchCount: row.watchCount, onWatchlist: row.onWatchlist,
      favorited: row.favorited,
    };
  });
  const opinions = friendOpinions({friends});
  opinions.friends.sort((a, b) => Number(b.recommends) - Number(a.recommends)
    || (b.rating ?? 0) - (a.rating ?? 0));
  return opinions;
}

export function friendOpinions(value: unknown): FriendOpinions {
  const seen = new Set<string>();
  const friends = list(object(value).friends).flatMap((value) => {
    const row = object(value),
      id = text(row.userId, text(row.id));
    if (!id || seen.has(id)) return [];
    const rawRating = number(row.rating),
      rating =
        rawRating !== null && rawRating >= 1 && rawRating <= 10
          ? rawRating
          : null;
    const watchCount = typeof row.watchCount === "number" && Number.isSafeInteger(row.watchCount) && row.watchCount > 0
      ? row.watchCount : 0;
    const watched = row.watched === true || watchCount > 0,
      recommends = row.recommends === true,
      onWatchlist = row.onWatchlist === true,
      favourite = row.favorited === true;
    const progress = episodeProgress(row.episodeProgress);
    if (rating === null && !watched && !recommends && !onWatchlist && !favourite && !progress) return [];
    seen.add(id);
    // Review snippets have no spoiler flag in this contract. Deliberately omit them.
    return [
      {
        person: person({
          ...row,
          id,
          avatar: row.avatar ?? { imageUrl: row.avatarUrl },
        }),
        rating,
        watched,
        ...(progress && {progress}),
        recommends,
        watchCount,
        onWatchlist,
        favourite,
      },
    ];
  });
  const ratings = friends.flatMap((row) =>
    row.rating === null ? [] : [row.rating],
  );
  return {
    friends,
    average: ratings.length
      ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
      : null,
    ratedCount: ratings.length,
    watchedCount: friends.filter((row) => row.watched).length,
    recommendedCount: friends.filter((row) => row.recommends).length,
  };
}

export interface Trailer {
  key: string;
  name: string;
  official: boolean;
}

export function titleTrailers(value: unknown, kind: MediaKind, id: number): Trailer[] {
  const seen = new Set<string>();
  const trailers: Trailer[] = [];
  for (const item of list(value)) {
    const row = object(item);
    const key = text(row.key).trim();
    if (!/^[\w-]{11}$/.test(key) || seen.has(key)) continue;
    if (row.site != null && text(row.site).toLowerCase() !== 'youtube') continue;
    if (row.videoTypeName != null && text(row.videoTypeName).toLowerCase() !== 'trailer') continue;
    if (row.movieId != null && (kind !== 'movie' || number(row.movieId) !== id)) continue;
    if (row.showId != null && (kind !== 'show' || number(row.showId) !== id)) continue;
    seen.add(key);
    trailers.push({key, name: text(row.name).trim() || 'Trailer', official: row.official === true});
  }
  // The catalogue can list a countdown or teaser before the main trailer.
  const rank = (item: Trailer) => (item.official ? 3 : 0) +
    (/^(official )?(series )?trailer$/i.test(item.name) ? 2 : /teaser|countdown/i.test(item.name) ? 0 : 1);
  return trailers.sort((a, b) => rank(b) - rank(a));
}
