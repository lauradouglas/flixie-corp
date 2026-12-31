export type JsonObject = Record<string, unknown>;
export const object = (value: unknown): JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
export const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];
export const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;
export const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : typeof value === "string" &&
        value.trim() &&
        Number.isFinite(Number(value))
      ? Number(value)
      : null;
export type MediaKind = "movie" | "show";
export interface Person {
  id: string;
  username: string;
  firstName: string;
  avatar: JsonObject;
  profileBadges: string[];
}
export interface Account extends Person {
  externalId: string;
  country: string;
  completedSetup: boolean;
}
export interface Film {
  id: number;
  kind: MediaKind;
  title: string;
  posterPath: string;
  releaseDate: string;
  runtime: number | null;
  overview: string;
  tagline: string;
  genres: string[];
  score: number | null;
  scoreCount: number;
  scoreSource: "Flixie" | "TMDB" | null;
  raw: JsonObject;
}
export interface DiaryEntry {
  recommended?:boolean|null;
  companions?: Person[];
  externalCompanion?: string;
  episode?: string;
  id: string;
  movie: Film;
  watchedAt: string | null;
  rating: number | null;
  notes: string;
  watchedAtCinema: boolean;
  review: { id: string; title: string; body: string; containsSpoilers: boolean } | null;
}
export type EpisodeProgress = {season: number; episode: number};
export function episodeProgress(value: unknown): EpisodeProgress | undefined {
  const row = object(value);
  const season = number(row.seasonNumber), episode = number(row.episodeNumber);
  if (!season || !episode || season < 1 || episode < 1 ||
      !Number.isSafeInteger(season) || !Number.isSafeInteger(episode)) return;
  return {season, episode};
}

export function progressLabel({season, episode}: EpisodeProgress) {
  return season === 1 && episode === 1 ? 'Started watching' : `Got to season ${season}, episode ${episode}`;
}

export interface Activity {
  progress?: EpisodeProgress;
  review?: {body: string; spoiler: boolean};
  id: string;
  kind: string;
  person: Person;
  film: Film | null;
  rating: number | null;
  createdAt: string;
}
export interface TitleReview {
  reactions?:Record<string,number>;
  myReaction?:string;
  id: string;
  person: Person;
  title: string;
  body: string;
  containsSpoilers: boolean;
  rating: number | null;
  createdAt: string;
}
export interface ContinuedShow {
  showId: number;
  title: string;
  posterPath: string;
  watched: number;
  total: number;
  next: { id: number; seasonNumber: number; episodeNumber: number; airDate: string } | null;
  last: { season: number; episode: number; title: string } | null;
}
export interface Arrangement {
  id:string; approvals:string[]; at:string; dateOnly:boolean; kind:string; hostId:string|null; venue:string;
}
export interface Plan {
  revision?:number; ownerId?:string; groupId?:string; arranged?:boolean; note?:string; openInvite?:boolean;
  inviteExpiresAt?:string; proposal?:Arrangement|null; votes?:Record<string,number[]>; confirmedFor?:string[];

  id: string;
  films: Film[];
  people: (Person & { response: "joined" | "pending" | "declined" | "included" | null; logged?: boolean; missed?: boolean; watchEntryId?:string; recapRating?:number|null; watchedAt?:string; hasReview?:boolean; shareRating?:boolean; previewOnly?:boolean; canShareRating?:boolean })[];
  reportedMissed?: string[];
  date: string;
  dateOnly: boolean;
  location: string;
  placeKind: string;
  hostId: string | null;
  status: string;
  confirmed: boolean;
  changesProposed: boolean;
  selectedMovieId: number | null;
}
export interface Pick {
  film: Film;
  reasons: string[];
  offers: string[];
}

export function badges(value: unknown): string[] {
  return list(value)
    .map((item) => (typeof item === "string" ? item : text(object(item).badge)))
    .filter(Boolean);
}
export function person(value: unknown): Person {
  const row = object(value);
  return {
    id: text(row.id),
    username: text(row.username, "Flixie member"),
    firstName: text(row.firstName),
    avatar: object(row.avatar),
    profileBadges: badges(row.profileBadges),
  };
}
export function account(value: unknown, uid: string): Account {
  const row = object(value);
  if (!text(row.id) || text(row.externalId) !== uid)
    throw new Error("Your Flixie profile could not be loaded.");
  const country = object(row.country);
  return {
    ...person(row),
    externalId: uid,
    country: text(
      country.abbreviation,
      text(
        country.iso3166_1,
        text(country.iso_3166_1, text(country.code, "GB")),
      ),
    ),
    completedSetup: row.completedSetup === true,
  };
}
export function film(value: unknown, kind: MediaKind = "movie"): Film {
  const row = object(value);
  const id = number(row.id);
  if (!id || !Number.isSafeInteger(id) || id < 1)
    throw new Error("This title is unavailable.");
  const ownScore = number(kind === "show" ? row.flixieScore : row.voteAverage);
  const ownCount =
    number(kind === "show" ? row.flixieRatingCount : row.voteCount) ?? 0;
  const sourceScore = number(
    row.tmdbVoteAverage ?? row.tmdbRating ?? row.vote_average,
  );
  const sourceCount = number(row.tmdbVoteCount ?? row.vote_count) ?? 0;
  const usesFlixie =
    ownCount >= 20 && ownScore !== null && ownScore > 0 && ownScore <= 10;
  const validSource =
    sourceScore !== null && sourceScore > 0 && sourceScore <= 10
      ? sourceScore
      : null;
  return {
    id,
    kind,
    title: text(row.title, text(row.name, "Untitled")),
    posterPath: text(row.posterPath, text(row.poster_path, text(row.poster))),
    releaseDate: text(
      row.releaseDate,
      text(row.release_date, text(row.firstAirDate, text(row.first_air_date))),
    ),
    runtime: number(row.runtime ?? row.episodeRuntime ?? row.episodeRunTime),
    overview: text(row.overview),
    tagline: text(row.tagline),
    genres: list(row.genres)
      .map((g) => (typeof g === "string" ? g : text(object(g).name)))
      .filter(Boolean),
    score: usesFlixie ? ownScore : validSource,
    scoreCount: usesFlixie ? ownCount : sourceCount,
    scoreSource: usesFlixie ? "Flixie" : validSource !== null ? "TMDB" : null,
    raw: row,
  };
}
export const mediaKey = (film: {kind: MediaKind; id: number}) => `${film.kind}:${film.id}`;

export function watchlist(value: unknown): Film[] {
  const row = object(value);
  const movies = Array.isArray(value)
    ? value
    : list(row.movieWatchlistWithWatchedStatus ?? row.movieWatchlist);
  const shows = list(row.showWatchlistWithWatchedStatus ?? row.showWatchlist);
  return [
    ...movies
      .filter((r) => object(r).removed !== true)
      .map((r) => film({ ...object(object(r).movie ?? r), watchlistAddedAt: text(object(r).createdAt), watched: object(r).watched === true })),
    ...shows
      .filter((r) => object(r).removed !== true)
      .map((r) => film({ ...object(object(r).show ?? r), watchlistAddedAt: text(object(r).createdAt), watched: object(r).watched === true }, "show")),
  ];
}
export function avatarBorder(badges: string[]): string {
  const priority = [
    "BORDER_CHRISTMAS_LIGHTS",
    "FOUNDER",
    "OG_USER",
    "VERIFIED",
    "FOUNDING_FILM_FRIEND",
    "EARLY_ADOPTER",
  ];
  const selected = badges.find((b) => b.startsWith("FRAME:"))?.slice(6);
  if (selected === "NONE") return "";
  if (selected && priority.includes(selected) && badges.includes(selected))
    return selected;
  return priority.find((b) => badges.includes(b)) ?? "";
}
export function diaryEntry(value: unknown): DiaryEntry {
  const row = object(value);
  const companions = new Map<string, Person>();
  function include(value: unknown) {
    const linked = person(value);
    if (linked.id && linked.id !== row.userId) companions.set(linked.id, linked);
  }
  for (const confirmation of list(row.watchPlanConfirmations).map(object)) {
    const plan = object(confirmation.request);
    include(plan.requesterId === row.userId ? plan.recipient : plan.requester);
    for (const participant of list(plan.participants).map(object)) include(participant.user);
  }
  for (const group of list(row.groupPlanResponses).map(object)) {
    for (const reply of list(object(group.request).responses).map(object)) include(reply.responder);
  }
  const invite = object(row.externalInvite);
  const linkedReview = list(row.reviews).map(object).find(item =>
    text(item.watchEntryId) === text(row.id) && text(item.userId) === text(row.userId) && text(row.userId) && text(item.body).trim());
  return {
    id: text(row.id),
    movie: film(row.movie),
    recommended:typeof row.recommended==="boolean"?row.recommended:null,
    ...(companions.size ? { companions: [...companions.values()] } : {}),
    ...(!invite.revokedAt && !invite.claimedById && text(invite.displayName)
      ? { externalCompanion: text(invite.displayName) } : {}),
    watchedAt: text(row.watchedAt) || null,
    rating: number(row.rating),
    notes: text(row.notes),
    watchedAtCinema: row.watchedAtCinema === true,
    review: linkedReview ? { id: text(linkedReview.id), title: text(linkedReview.title), body: text(linkedReview.body), containsSpoilers: linkedReview.containsSpoilers === true } : null,
  };
}
export function activity(value: unknown): Activity {
  const row = object(value);
  const media = row.movie ?? row.show;
  const kind = text(row.type).replaceAll('_', '-');
  const nested = object(row.review);
  const linked = kind === 'watched-movie' && text(row.id) && nested.watchEntryId === row.id &&
    nested.userId === row.userId && nested.movieId === object(row.movie).id;
  const opinion = linked ? nested : row;
  return {
    id: text(row.id),
    kind: text(row.type),
    ...(kind === 'show-progress' && {progress: episodeProgress(row)}),
    ...((linked || kind.endsWith('-review')) && text(opinion.body) && {
      review: {body: text(opinion.body), spoiler: opinion.containsSpoilers !== false},
    }),
    person: person(row.user ?? { ...row, id: row.userId }),
    film: media ? film(media, row.show ? "show" : "movie") : null,
    rating: number(row.rating),
    createdAt: text(row.createdAt),
  };
}
export function review(value: unknown): TitleReview {
  const row = object(value);
  const { id, username, avatar, profileBadges } = object(row.user);
  return {
    id: text(row.id),
    person: person({ id, username, avatar, profileBadges }),
    ...(row.reactions ? {reactions:Object.fromEntries(Object.entries(object(row.reactions)).map(([k,v])=>[k,number(v)??0])),myReaction:text(row.myReaction)} : {}),
    title: text(row.title),
    body: text(row.body),
    containsSpoilers: row.containsSpoilers === true,
    rating: number(row.rating ?? object(row.watchEntry).rating),
    createdAt: text(row.createdAt),
  };
}
export function continued(value: unknown): ContinuedShow {
  const row = object(value),
    last = object(row.lastWatchedEpisode),
    next = object(object(row.quickProgress).nextEpisode);
  const id = number(next.id), seasonNumber = number(next.seasonNumber), episodeNumber = number(next.episodeNumber);
  const airDate = text(next.airDate).slice(0, 10);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(airDate) && Number.isFinite(Date.parse(airDate)) &&
    new Date(airDate).toISOString().slice(0, 10) === airDate;
  return {
    showId: number(row.showId) ?? 0,
    title: text(row.name, text(row.title, "TV show")),
    posterPath: text(row.posterPath),
    watched: number(row.watchedEpisodes) ?? 0,
    total: number(row.totalEpisodes) ?? 0,
    next: row.episodeMetadataUnavailable !== true && validDate && id && seasonNumber && episodeNumber &&
      [id, seasonNumber, episodeNumber].every(n => Number.isSafeInteger(n) && n > 0)
      ? {id, seasonNumber, episodeNumber, airDate} : null,
    last:
      number(last.episodeNumber) !== null
        ? {
            season: number(last.seasonNumber) ?? 1,
            episode: number(last.episodeNumber) ?? 1,
            title: text(last.title),
          }
        : null,
  };
}
export function plan(value: unknown): Plan {
  const row = object(value),
    schedule = object(row.schedule),
    where = object(row.where);
  if (!text(row.id)) throw new Error("This Watch Plan could not be loaded.");
  const people = list(row.people).map((value) => {
    const participant = object(value), user = person(participant.user);
    const response = text(participant.response);
    return { ...user,...(row.revision ? {previewOnly:participant.previewOnly===true,watchEntryId:text(participant.watchEntryId),recapRating:number(participant.recapRating),watchedAt:text(participant.watchedAt),shareRating:participant.shareRating===true,canShareRating:participant.canShareRating===true,hasReview:participant.hasReview===true}:{}), response: ["joined", "pending", "declined", "included"].includes(response) ? response as Plan["people"][number]["response"] : null, logged: participant.logged === true, missed: participant.missed === true };
  }).filter((user, index, all) => user.id && all.findIndex(p => p.id === user.id) === index);
  const pending=object(row.proposal), proposedDate=object(pending.schedule), proposedPlace=object(pending.where);
  const active=new Set(people.filter(p=>p.response==='included'||p.response==='joined').map(p=>p.id));
  const proposal = text(pending.id) ? {id:text(pending.id), approvals:list(pending.approvals).map(id=>text(id)).filter(id=>active.has(id)),at:text(proposedDate.at),dateOnly:proposedDate.dateOnly===true,kind:text(proposedPlace.kind),hostId:text(proposedPlace.hostId)||null,venue:text(proposedPlace.venue)} : null;
  const date = text(schedule.date, text(schedule.at, text(schedule.dateTime)));
  return {
    id: text(row.id),
    ...(row.revision ? {revision:number(row.revision)??undefined,ownerId:text(row.ownerId),note:text(row.note),arranged:row.arranged===true,groupId:text(row.groupId),openInvite:row.openInvite===true,
      inviteExpiresAt:text(row.inviteExpiresAt),proposal,confirmedFor:list(row.confirmedFor).map(id=>text(id)),
      // Scoped list rows omit the vote map. An empty map is a fully loaded poll.
      votes:row.votes == null ? undefined : Object.fromEntries(Object.entries(object(row.votes))
        .filter(([id]) => active.has(id))
        .map(([id,picks]) => [id,list(picks).filter((n):n is number => typeof n === 'number')]))}:{}),
    films: list(row.films).map((f) => film(f)),
    people,
    reportedMissed: [...new Set(Object.values(object(row.attendance)).flatMap(report => Object.entries(object(report)).filter(([, value]) => value === 'missed').map(([id]) => id)))],
    date,
    dateOnly: schedule.dateOnly === true || /^\d{4}-\d{2}-\d{2}$/.test(date),
    location: text(where.venue).trim(),
    placeKind: text(where.kind),
    hostId: text(where.hostId) || null,
    status: text(row.status, text(row.phase, "active")),
    confirmed: row.confirmed === true,
    changesProposed: row.proposal != null,
    selectedMovieId: number(row.selectedMovieId),
  };
}
export function pick(value: unknown): Pick {
  const row = object(value);
  return {
    film: film(row),
    reasons: list(row.reasonDetails)
      .map((r) => text(object(r).text))
      .filter(Boolean),
    offers: [
      ...new Set(
        list(object(row.availability).viewers).flatMap((v) =>
          list(object(v).offers).map((o) => {
            const offer = object(o);
            return [
              text(offer.providerName),
              text(offer.region),
              text(offer.type),
            ]
              .filter(Boolean)
              .join(" · ");
          }),
        ),
      ),
    ],
  };
}
export function imageUrl(path: string, size = "w342"): string | undefined {
  if (/^\/[A-Za-z0-9_./-]+$/.test(path))
    return `https://image.tmdb.org/t/p/${size}${path}`;
  try {
    const url = new URL(path);
    if (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname))
    )
      return url.href;
  } catch {}
  return undefined;
}
export function avatarUrl(avatar: JsonObject): string | undefined {
  const path =
    text(avatar.iconImageUrl) ||
    text(avatar.iconUrl) ||
    text(avatar.thumbnailUrl) ||
    text(avatar.imageUrl) ||
    text(avatar.originalUrl) ||
    text(avatar.url);
  return imageUrl(path, "w185");
}
export function movieMeta(value: Film): string {
  return [
    value.releaseDate.slice(0, 4),
    value.runtime
      ? `${Math.floor(value.runtime / 60)}h ${value.runtime % 60}m`
      : null,
    ...value.genres.slice(0, 2),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function viewDate(value: string | null): string {
  if (!value) return "Date not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not set"
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}
