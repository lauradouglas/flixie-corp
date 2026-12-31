import {readMembership} from './closeMembership';
import type { Reminder, ReminderMode } from '../editorial/releaseSchedule';
import { reactionSummary, reactionKey, opinionTypes, type ReactionTarget } from './reactionState';
import { collectionPages, watchlistFields, type CollectionSpec } from './collectionPages';
import { savedTitlePages } from './savedTitlePages';
import { freshness, PublicReads, reusableCataloguePath } from './publicReads';
import { catalogueSearchPage, type SearchScope } from './catalogueSearch';
import type { WatchedFilters } from './watchedLibrary';
import { diaryParams, parseDiaryCalendar, parseDiaryPage, type DiaryFilters, type DiaryPageData } from './diaryPage';
import { validPersonId } from './personDetails';
import { connectionState, friendRequests, inboxPage, peopleSearch } from './social';
import {liveDiscoveryFilms, discoveryCountry, discoveryYear, validDiscoveryCountry} from './publicDiscovery';
import { castMembers, friendOpinions, movieActivityOpinions, titlePhotos } from "./titleDetails";
import { maxSavedProviders, savedProviders } from "./watchProviders";
import { directorPeople, talent, talentCredits } from "./personDetails";
import { userProfile, profilePosts, profileFriends, visibleLists, canShowList, type UserProfile } from './userProfiles';
import { rankedFavourites, sameFavouriteMembership, type RankedFavourite } from './favouriteRanking';
import { showSeasons, type SeasonProgressChange, type ShowSeason } from './showSeasons';
import { maxCatchUpEpisodes } from './episodeCatchUp';
import { planReceiptMatches, type PlanCreateInput } from './watchPlanCreation';
import { pickGroupMembers, pickGroups, pickRequest, pickResults, type PickPreferences } from './pickForUs';
import {
  account,
  activity,
  continued,
  diaryEntry,
  film,
  list,
  mediaKey,
  object,
  number,
  pick,
  plan,
  person,
  type Person,
  type Plan,
  review,
  text,
  watchlist,
  type Account,
  type Film,
  type DiaryEntry,
  type MediaKind,
  type JsonObject,
} from "./models";
// Cache only parsing code, never a member's data. Retry a failed chunk fetch.
let historyModule: Promise<typeof import('./watchedLibrary')> | undefined;
function loadWatchedLibrary() {
  return historyModule ??= import('./watchedLibrary').catch(error => {
    historyModule = undefined;
    throw error;
  });
}

function validReviewCount(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export interface WatchlistFit {
  tier: 'match' | 'possible';
  reasons: string[];
}

export const movieBatchSize = 25;
export type PlanPage = {items: Plan[]; nextCursor: string | null};
type PlanScope = 'upcoming' | 'active' | 'past' | 'cancelled';
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly code = "",
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export class SessionChanged extends Error {
  constructor() {
    super("Your account changed. Please try again.");
  }
}
export interface Identity {
  uid: string;
  token(force?: boolean): Promise<string>;
}
export interface PickWatchMemory {
  watchedAt: string | null;
  watchedAtCinema: boolean;
  notes: string;
  companions: Person[];
  externalName: string;
}
export interface ReaderVote {
  filmId: string;
  totalVotes: number;
  results: {filmId: string; percentage: number}[];
}
export interface PickReaderDetails {
  ratings: Record<string, number>;
  watches: Record<string, PickWatchMemory>;
}
export interface MovieWatchInput {
  watchEntryId?: string;
  movieId: number;
  watchedAt: string | null;
  companionIds?: string[];
  externalCompanionName?: string;
  rating: number | null;
  recommended: boolean | null;
  notes: string;
  watchedAtCinema: boolean;
}
export interface MovieReviewInput {
  title: string;
  body: string;
  rating: number;
  recommended: boolean;
  containsSpoilers: boolean;
}
export interface ShowRatingValue { rating: number | null; recommendation: 'recommend' | 'neutral' | 'avoid' }
interface RequestOptions {
  method?: string;
  body?: unknown;
  public?: boolean;
  signal?: AbortSignal;
  timeout?: number;
}
export const trendingMovieLimit = 12;

export class FlixieApi {
  private readonly publicReads = new PublicReads();
  clearPublicReads() { this.publicReads.clear(); }

  constructor(
    readonly baseUrl: string,
    private identity: () => Identity | null,
    private transport: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {}
  assertIdentity(uid: string) {
    if (this.identity()?.uid !== uid) throw new SessionChanged();
  }
  async trendingMovies(signal: AbortSignal): Promise<Film[]> {
    // A verified member's country determines the chart. Keep it out of the guest cache.
    const raw = await this.request('/trending/movie/week', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    const rows = list(raw).slice(0, 100).map(object).filter(row =>
      text(row.mediaType ?? row.media_type, 'movie').toLowerCase() === 'movie');
    return liveDiscoveryFilms(rows, 'movie', rows.length).filter(item => item.posterPath).slice(0, trendingMovieLimit).map(item => {
      // The cached weekly feed can supply a weekday-first date.
      const releaseDate = /^\d{4}-/.test(item.releaseDate) ? item.releaseDate : discoveryYear(item.releaseDate);
      const row = rows.find(row => row.id === item.id);
      const backdrop = text(row?.backdropPath);
      const backdropPath = /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(backdrop) ? backdrop : '';
      const duration = number(row?.runtime);
      const runtime = duration && duration > 0 ? duration : null;
      return {...item, releaseDate, runtime, raw: {
        ...item.raw, releaseDate, overview: item.overview, genres: item.genres, backdropPath, runtime,
      }};
    });
  }
  async discovery(kind: MediaKind, signal?: AbortSignal, region = 'GB') {
    if (!validDiscoveryCountry(region)) throw new Error('Choose a supported country.');
    return liveDiscoveryFilms(
      await this.request(
        kind === 'movie'
          ? `/movies/popular?region=${encodeURIComponent(discoveryCountry(region))}`
          : '/trending/show/week',
        { public: true, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : undefined },
      ),
      kind,
    );
  }
  async detectedCountry(signal?:AbortSignal):Promise<string|null> {
    const raw=object(await this.request('/guest/country',{public:true,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(4000)]):AbortSignal.timeout(4000)}));
    return validDiscoveryCountry(raw.country);
  }
  async cinemaDiscovery(region: string, signal?: AbortSignal) {
    if (discoveryCountry(region) !== region) throw new Error('Choose a supported cinema country.');
    return liveDiscoveryFilms(
      await this.request(`/movies/now_playing?region=${encodeURIComponent(region)}`, {
        public: true,
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : undefined,
      }),
      'movie',
    );
  }
  async request(
    path: string,
    options: RequestOptions = {},
  ): Promise<unknown> {
    if (!path.startsWith("/") || path.startsWith("//"))
      throw new Error("Invalid API path");
    if (options.public && (options.method ?? "GET") === "GET" && options.body === undefined && reusableCataloguePath(path)) {
      return this.publicReads.read(path, options.signal, (signal, ttl) =>
        this.sendRequest(path, { ...options, signal }, ttl));
    }
    return this.sendRequest(path, options);
  }

  private collection(path: string, options: RequestOptions, spec: CollectionSpec) {
    const uid = options.public ? undefined : this.identity()?.uid;
    return collectionPages(path, async url => {
      if (uid) this.assertIdentity(uid);
      options.signal?.throwIfAborted();
      const signal = options.signal && options.timeout
        ? AbortSignal.any([options.signal, AbortSignal.timeout(options.timeout)]) : options.signal;
      const raw = await this.request(url, {...options, signal});
      signal?.throwIfAborted();
      if (uid) this.assertIdentity(uid);
      return raw;
    }, spec);
  }

  private async sendRequest(path: string, options: RequestOptions, ttl?: (ms: number) => void): Promise<unknown> {
    const session = options.public ? null : this.identity(),
      method = options.method ?? "GET";
    if (!options.public && !session)
      throw new ApiError("Sign in to continue.", 401);
    const send = async (force = false): Promise<Response> => {
      const headers: Record<string, string> = { Accept: path.startsWith("/watch-plans") ? "application/json; plan-version=2" : "application/json" };
      if (options.body !== undefined)
        headers["Content-Type"] = "application/json";
      if (session)
        headers.Authorization = `Bearer ${await session.token(force)}`;
      if (session && this.identity()?.uid !== session.uid)
        throw new SessionChanged();
      return this.transport(this.baseUrl + path, {
        method,
        headers,
        credentials: "omit",
        cache: ttl ? "default" : "no-store",
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal ?? AbortSignal.timeout(options.timeout ?? 15000),
      });
    };
    let response: Response;
    try {
      response = await send();
      if (
        response.status === 401 &&
        session &&
        this.identity()?.uid === session.uid
      )
        response = await send(true);
    } catch (error) {
      if (error instanceof SessionChanged || options.signal?.aborted)
        throw error;
      throw new ApiError("The connection was interrupted. Please try again.");
    }
    if (session && this.identity()?.uid !== session.uid)
      throw new SessionChanged();
    const body = await response.text();
    let data: unknown;
    try {
      data = body ? JSON.parse(body) : null;
    } catch {
      data = null;
    }
    if (!response.ok) {
      const row = object(data),
        code = text(row.code),
        detail = text(row.error, text(row.message));
      const safe =
        detail &&
        detail.length < 250 &&
        !/prisma|sql|stack|<|https?:/i.test(detail);
      throw new ApiError(
        response.status === 401
          ? "Please sign in again."
          : response.status >= 500
            ? "Flixie could not complete that request. Please try again."
            : safe
              ? detail
              : "That could not be completed. Please try again.",
        response.status,
        code,
      );
    }
    if (session && this.identity()?.uid !== session.uid) throw new SessionChanged();
    if (ttl && data != null && !object(data).cataloguePreview && !object(data).episodeMetadataUnavailable && !object(data).userState)
      ttl(freshness(response.headers));
    return data;
  }
  async profile(uid: string): Promise<Account | null> {
    try {
      const raw = await this.request(
        `/users/external-id/${encodeURIComponent(uid)}?profileOnly=true`,
      );
      return raw === null ? null : account(raw, uid);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
  async userProfile(id: string, signal?: AbortSignal) {
    return userProfile(await this.request(`/profiles/${encodeURIComponent(id)}`,{signal}),id==='me'?undefined:id);
  }
  async profileSection(id:string,section:'activity'|'reviews',cursor?:string|null,signal?:AbortSignal) {
    return profilePosts(await this.request(`/profiles/${encodeURIComponent(id)}/${section}${cursor?'?cursor='+encodeURIComponent(cursor):''}`,{signal}));
  }
  async searchPeople(uid:string,ownerId:string,query:string,signal?:AbortSignal){
    this.assertIdentity(uid);const q=query.trim().replace(/^@/,'');
    if(q.length<2||q.length>50)throw new ApiError('Enter between 2 and 50 characters of a username.');
    return peopleSearch(await this.request(`/users/search?q=${encodeURIComponent(q)}`,{signal}),ownerId);
  }
  async friendRequests(uid:string,ownerId:string,signal?:AbortSignal){
    this.assertIdentity(uid);return friendRequests(await this.collection('/profiles/me/friend-requests', {signal}, {pageSize: 100}),ownerId);
  }
  async sendFriendRequest(uid: string, ownerId: string, target: {id: string; username: string}) {
    this.assertIdentity(uid);
    if (!target.id || target.id === ownerId || !target.username) throw new ApiError('Choose another person to invite.');
    const row = object(await this.request('/profiles/me/friend-requests', {
      method: 'POST', body: {ownerId, recipientId: target.id, username: target.username},
    }));
    if (row.type !== 'FRIEND_REQUEST' || !text(row.id) || row.requesterId !== ownerId ||
        row.recipientId !== target.id || row.status !== 'PENDING' || !text(row.createdAt))
      throw new ApiError('The friend request could not be confirmed. Refresh requests before sending again.');
    return {id: text(row.id), createdAt: text(row.createdAt), status: row.status};
  }
  async replyToFriend(uid: string, ownerId: string, id: string, status: 'ACCEPTED' | 'DECLINED') {
    this.assertIdentity(uid);
    const row = object(await this.request(`/profiles/me/friend-requests/${encodeURIComponent(id)}`, {
      method: 'PUT', body: {ownerId, status},
    }));
    if (row.type !== 'FRIEND_REQUEST' || row.id !== id || row.recipientId !== ownerId ||
        !text(row.requesterId) || row.requesterId === ownerId || row.status !== status)
      throw new ApiError('Your reply could not be confirmed. Refresh your requests.');
    return {id, status, requesterId: text(row.requesterId)};
  }
  async cancelFriendRequest(uid: string, ownerId: string, id: string) {
    this.assertIdentity(uid);
    const row = object(await this.request(`/profiles/me/friend-requests/${encodeURIComponent(id)}`, {
      method: 'DELETE', body: {ownerId},
    }));
    if (row.userId !== ownerId || row.id !== id || row.cancelled !== true)
      throw new ApiError('Cancellation could not be confirmed. Refresh requests.');
    return {id};
  }
  async removeFriend(uid: string, ownerId: string, id: string) {
    this.assertIdentity(uid);
    if (!id || id === ownerId) throw new ApiError('Choose a friend to remove.');
    const row = object(await this.request(`/profiles/me/friends/${encodeURIComponent(id)}`, {
      method: 'DELETE', body: {ownerId},
    }));
    if (row.userId !== ownerId || row.friendId !== id || row.friends !== false)
      throw new ApiError('The friendship change could not be confirmed. Refresh your friends.');
    return {friendId: id};
  }
  inbox(uid: string, ownerId: string, cursor?: string | null, signal?: AbortSignal): Promise<ReturnType<typeof inboxPage>>;
  inbox(uid: string, ownerId: string, cursor: null, signal: AbortSignal, mode: 'count'): Promise<ReturnType<typeof inboxPage> | {unreadCount: number}>;
  async inbox(uid: string, ownerId: string, cursor?: string | null, signal?: AbortSignal, mode?: 'count') {
    this.assertIdentity(uid);
    const query = new URLSearchParams({page: 'true'});
    if (cursor) query.set('cursor', cursor);
    if (mode === 'count') query.set('countOnly', 'true');
    const row = object(await this.request(`/notifications/user/${encodeURIComponent(ownerId)}?${query}`, {signal}));
    // Older APIs ignore countOnly. Reuse their validated page when the inbox opens.
    if (mode !== 'count' || 'items' in row) return inboxPage(row, ownerId);
    const count = row.unreadCount;
    if (row.userId !== ownerId || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0)
      throw new ApiError('Your unread count could not be loaded.');
    return {unreadCount: count};
  }
  async setNotificationRead(uid:string,id:string,read:boolean){
    this.assertIdentity(uid);const row=object(await this.request('/notifications/update',{method:'POST',body:{id,read}}));
    if(row.id!==id||row.read!==read)throw new ApiError('The read status could not be confirmed. Refresh your inbox.');
  }
  async readAllNotifications(uid:string){
    this.assertIdentity(uid);const row=object(await this.request('/notifications/read-all',{method:'POST',body:{}}));
    if(row.success!==true)throw new ApiError('Your inbox could not be marked read. Refresh it before trying again.');
  }
  async writePlan(uid:string,current:Plan,endpoint:'change'|'link'|'log'|'solo',fields:Record<string,unknown>){
    this.assertIdentity(uid);
    if(!current.revision)throw new ApiError('Refresh this plan before making changes.');
    const raw=object(await this.request('/watch-plans/'+encodeURIComponent(current.id)+(endpoint==='change'?'':'/'+endpoint),{
      method:endpoint==='change'?'PATCH':'POST',body:{...(endpoint==='change'?{change:fields}:fields),revision:current.revision}
    }));
    const value=plan(endpoint==='link'?raw.plan:raw);
    if(value.id!==(endpoint==='solo'?fields.id:current.id) || !value.revision)throw new ApiError('Refresh to check your changes.');
    return {plan:value,token:endpoint==='link'?text(raw.token):''};
  }
  async previewPlanInvite(token:string,signal:AbortSignal){
    const raw=object(await this.request('/plan-invites/preview',{public:true,method:'POST',signal,body:{token}}));
    const when=object(raw.schedule);
    return {inviter:text(raw.inviter),revision:Number(raw.revision),date:text(when.at),dateOnly:when.dateOnly===true,place:text(raw.place),confirmed:raw.confirmed===true,
      selectedMovieId:Number(raw.selectedMovieId)||null,films:list(raw.films).map(value=>film(value))};
  }
  async respondToPlanInvite(uid:string,input:{token:string;expectedActor:string;revision:number;response:'join'|'decline';movieIds?:number[]}){
    this.assertIdentity(uid);
    const id=text(object(await this.request('/watch-plans/claim',{method:'POST',body:input})).id);
    if(id!==input.token.slice(0,36))throw new ApiError('Could not confirm the invitation.');
    return id;
  }
  async watchPlan(uid:string,id:string,signal?:AbortSignal){
    this.assertIdentity(uid);const value=plan(await this.request(`/watch-plans/${encodeURIComponent(id)}`,{signal}));
    if(value.id!==id)throw new ApiError('This Watch Plan could not be loaded.');return value;
  }
  async profileFriends(signal?:AbortSignal) {
    return profileFriends(await this.collection('/profiles/me/friends', {signal}, {fields: ['items'], allowEmpty: true}));
  }
  async favouriteRanking(ownerUid: string, ownerId: string, kind: MediaKind, signal?: AbortSignal) {
    this.assertIdentity(ownerUid);
    return rankedFavourites(await this.collection(`/users/${encodeURIComponent(ownerId)}/${kind}/favorites`, {signal}, {pageSize: 500}), ownerId, kind);
  }
  private async writeFavourites(ownerId: string, kind: MediaKind, change: {mediaId: number; enabled: boolean} | {ids: string[]; expected: string[]}) {
    const receipt = object(await this.request(`/profiles/me/favourites/${kind}`, {
      method: 'PUT', body: {ownerId, ...change},
    }));
    if (receipt.userId !== ownerId || receipt.kind !== kind || !Array.isArray(receipt.items))
      throw new ApiError('The favourite change could not be confirmed. Reload your favourites before trying again.');
    return rankedFavourites(receipt.items, ownerId, kind);
  }
  async setFavourite(ownerUid: string, ownerId: string, kind: MediaKind, mediaId: number, enabled: boolean) {
    this.assertIdentity(ownerUid);
    if (!Number.isSafeInteger(mediaId) || mediaId <= 0) throw new ApiError('Choose a valid film or show.');
    const saved = await this.writeFavourites(ownerId, kind, { mediaId, enabled });
    if (saved.some(item => item.film.id === mediaId) !== enabled)
      throw new ApiError('The favourite change could not be confirmed. Reload your favourites before trying again.');
    return saved;
  }
  async saveFavouriteRanking(ownerUid: string, ownerId: string, kind: MediaKind, draft: RankedFavourite[], original = [...draft].sort((a,b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))) {
    this.assertIdentity(ownerUid);
    if (!draft.length || !sameFavouriteMembership(draft, original) || draft.some(item => item.film.kind !== kind))
      throw new ApiError('Choose a valid favourite order.');
    const saved = await this.writeFavourites(ownerId, kind, {
      ids: draft.map(item => item.id), expected: original.map(item => item.id),
    });
    if (!sameFavouriteMembership(draft, saved) || saved.some((item, index) =>
        item.id !== draft[index].id || item.film.id !== draft[index].film.id || item.rank !== index + 1))
      throw new ApiError('The saved order could not be confirmed. Your draft is still here; reload or try saving again.');
    return saved;
  }
  async avatars(signal?:AbortSignal) {
    const row=object(await this.request('/avatars',{signal}));
    if (!Array.isArray(row.avatars)) throw new Error('Avatars could not be loaded.');
    return row.avatars.map(object).filter(a=>Number.isSafeInteger(a.id)&&Number(a.id)>0);
  }
  async chooseAvatar(ownerUid:string,id:number|null) {
    this.assertIdentity(ownerUid);
    return this.request('/users/me/avatar',id===null?{method:'DELETE'}:{method:'PATCH',body:{avatarId:id}});
  }
  async chooseBorder(ownerUid:string,border:string) {
    this.assertIdentity(ownerUid);
    return this.request('/users/me/avatar-border',{method:'PATCH',body:{border}});
  }
  async editProfile(ownerUid: string, owner: string, field: 'username' | 'bio' | 'countryId', value: string | number) {
    this.assertIdentity(ownerUid);
    return this.request(`/users/update/field/${encodeURIComponent(owner)}`, {
      method: 'PUT',
      body: { [field]: value },
    });
  }
  async profileLists(owner: string, relationship: UserProfile['relationship'], signal?: AbortSignal) {
    const rows = await this.request(`/users/${encodeURIComponent(owner)}/lists`, { signal });
    return visibleLists(rows, owner, relationship);
  }
  async profileListItems(
    owner: string,
    relationship: UserProfile['relationship'],
    id: string,
    signal?: AbortSignal,
  ) {
    const data = object(
      await this.request(`/users/${encodeURIComponent(owner)}/lists/${encodeURIComponent(id)}/items`, { signal }),
    );
    const details = object(data.list);
    if (details.id !== id || !canShowList(details.visibility, relationship)) {
      throw new ApiError('This list is no longer available.');
    }
    return list(data.items)
      .map(object)
      .filter((row) => !row.removed && (row.movie || row.show))
      .map((row) => ({
        ...(row.movie ? film(row.movie) : film(row.show, 'show')),
        addedAt:text(row.createdAt),
        addedBy:relationship==='self'&&object(row.addedBy).id?person(row.addedBy):undefined,
      }));
  }
  async profileOverlap(id: string, signal: AbortSignal) {
    const pair = object(await this.request(`/profiles/${encodeURIComponent(id)}/overlap`, { signal }));
    return {
      favourites: list(pair.favourites).map((v) => film(v)),
      watchlist: list(pair.watchlist).map((v) => film(v)),
      ratings: list(pair.ratings)
        .map(object)
        .map((r) => ({ film: film(r.movie), mine: number(r.mine), theirs: number(r.theirs) })),
    };
  }
  async following(uid: string, id: string, following?: boolean, signal?: AbortSignal) {
    this.assertIdentity(uid);
    const result = object(
      await this.request(
        `/community/profiles/${encodeURIComponent(id)}/follow`,
        following === undefined ? { signal } : { method: 'PUT', body: { following } },
      ),
    );
    if (typeof result.following !== 'boolean' || (following !== undefined && result.following !== following))
      throw new ApiError('Couldn’t confirm follow status.');
    return result.following;
  }
  async closeMembership(uid: string, id: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const [membership, recipients] = await Promise.all([
      this.closeDirectory(uid, signal),
      this.request('/users/me/close-friends/recipients', { signal })
    ]);
    const mutual = membership.friends.some(f => f.id === id);
    return { mine: mutual || membership.legacy.some(f=>f.id===id), mutual,
      pending: membership.requests.find(r=>r.user.id===id),
      canSend: list(object(recipients).friends).some(f => object(f).id === id) };
  }
  async closeDirectory(uid:string, signal:AbortSignal) {
    this.assertIdentity(uid);
    return readMembership(await this.request('/users/me/close-friends?requests=true',{signal}));
  }
  async inviteClose(uid:string, friendId:string) {
    this.assertIdentity(uid);
    const result=object(await this.request('/users/me/close-friends/requests',{method:'POST', body:{friendId}}));
    if(!result.id || result.status!=='pending') throw new ApiError('The invitation could not be confirmed.');
  }
  async respondClose(uid:string, requestId:string, decision:'accept'|'decline'|'cancel'){
    this.assertIdentity(uid);
    const result = object(await this.request('/users/me/close-friends/requests/'+encodeURIComponent(requestId),{method:'PUT',body:{decision}}));
    const expected = {accept:'accepted',decline:'declined',cancel:'cancelled'}[decision];
    if(result.id!==requestId || result.status!==expected)throw new ApiError('Could not confirm this request. Refresh Close Friends.');
  }
  async setClose(uid: string, id: string, active: boolean) {
    this.assertIdentity(uid);
    const result = object(
      await this.request('/users/me/close-friends/' + encodeURIComponent(id), { method: 'PUT', body: { active } }),
    );
    if (result.senderId !== id || result.active !== active)
      throw new ApiError('The Close Friends change could not be confirmed.');
  }
  async pairCollection(uid: string, id: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const result = object(
      await this.request('/users/me/close-friends/saved-for-us/' + encodeURIComponent(id), { signal }),
    );
    if (result.friendId !== id || !Array.isArray(result.items)) throw new ApiError('Collection unavailable.');
    const title = (row: JsonObject) => film(row.title, object(row.title).type === 'show' ? 'show' : 'movie');
    const rows = result.items.map(object);
    return {
      sharing: result.sharing === true,
      matches: result.matches === true,
      agreed: rows.filter((i) => i.agreed === true || i.category === 'agreed').map(title),
      both: result.matches === true ? rows.filter((i) => i.category === 'both').map(title) : [],
      together: list(result.together).map(object).map(title),
      pending: list(result.pending)
        .map(object)
        .map((row) => ({
          id: text(row.id),
          mine: row.mine === true,
          film: title(row),
          note: text(row.note),
          watchedOn: text(row.watchedOn),
        })),
    };
  }
  async changePair(
    uid: string,
    id: string,
    change:
      | { enabled: boolean }
      | { film: Film; draft: string; note?: string }
      | { request: string; decision: 'accept' | 'decline' | 'cancel' },
  ) {
    this.assertIdentity(uid);
    const root = '/users/me/close-friends/saved-for-us/' + encodeURIComponent(id);
    if ('enabled' in change) {
      const result = object(
        await this.request(root + '/sharing', { method: 'PUT', body: { enabled: change.enabled } }),
      );
      if (result.enabled !== change.enabled) throw new ApiError('Could not confirm your sharing setting.');
    } else if ('film' in change) {
      const result = object(
        await this.request(root + '/requests', {
          method: 'POST',
          body: { id: change.draft, type: change.film.kind, titleId: change.film.id, ...(change.note ? {note: change.note} : {}) },
        }),
      );
      if (result.id !== change.draft) throw new ApiError('Could not confirm your invitation.');
    } else {
      const result = object(
        await this.request(root + '/requests/' + encodeURIComponent(change.request), {
          method: 'PUT',
          body: { decision: change.decision },
        }),
      );
      if (result.id !== change.request) throw new ApiError('Could not confirm this change.');
    }
  }
  async recommend(uid: string, id: string, title: Film, note: string) {
    this.assertIdentity(uid);
    await this.request('/users/me/close-friends/recommendations', {
      method: 'POST',
      body: {
        recipientId: id,
        type: title.kind,
        titleId: title.id,
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    });
  }
  async privateItems(uid: string, id: string, kind: 'recommendations' | 'episode-messages', signal: AbortSignal) {
    this.assertIdentity(uid);
    const items: JsonObject[] = [];
    let cursor = '';
    do {
      const result = object(
        await this.request(
          '/users/me/close-friends/' + kind + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
          { signal },
        ),
      );
      items.push(
        ...list(result.items)
          .map(object)
          .filter((i) =>
            kind === 'recommendations'
              ? object(i.sender).id === id && i.status === 'pending'
              : object(i.friend).id === id,
          ),
      );
      const next = text(result.nextCursor);
      if (!next || cursor === next) break;
      cursor = next;
    } while (!signal.aborted);
    return items;
  }
  async decideRecommendation(uid: string, id: string, decision: 'accept' | 'decline') {
    this.assertIdentity(uid);
    await this.request('/users/me/close-friends/recommendations/' + encodeURIComponent(id), {
      method: 'PUT',
      body: { decision },
    });
  }
  async openEpisode(uid: string, id: string) {
    this.assertIdentity(uid);
    const result = object(
      await this.request('/users/me/close-friends/episode-messages/' + encodeURIComponent(id) + '/open', {
        method: 'POST',
        body: {},
      }),
    );
    if (result.id !== id) throw new ApiError('This conversation is unavailable.');
    return list(result.items)
      .map(object)
      .map((row) => ({ text: text(row.text), mine: row.mine === true }))
      .reverse();
  }
  async directChat(uid: string, owner: string, id: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const result = object(
      await this.request('/conversations/direct', {
        method: 'POST',
        signal,
        body: { userId: owner, otherUserId: id },
      }),
    );
    const members = list(result.memberIds);
    if (
      !text(result.id) ||
      result.type !== 'dm' ||
      members.length !== 2 ||
      !members.includes(id) ||
      !members.includes(owner)
    )
      throw new ApiError('Chat unavailable.');
    return text(result.id);
  }
  async messages(uid: string, owner: string, conversation: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const page = object(
      await this.request(
        `/conversations/${encodeURIComponent(conversation)}/messages?userId=${encodeURIComponent(owner)}&limit=40`,
        { signal },
      ),
    );
    return list(page.messages)
      .map(object)
      .map((item) => ({
        id: text(item.id),
        mine: item.senderId === owner,
        text: item.type === 'text' ? text(item.text) : 'Shared an item in Flixie',
      }));
  }
  async message(uid: string, owner: string, conversation: string, message: string) {
    this.assertIdentity(uid);
    await this.request(`/conversations/${encodeURIComponent(conversation)}/messages`, {
      method: 'POST',
      body: { senderId: owner, text: message.trim() },
    });
  }
  async diaryEpisodes(uid: string, owner: string, signal?: AbortSignal): Promise<import('./models').DiaryEntry[]> {
    this.assertIdentity(uid);
    const row = object(await this.request('/users/me/diary-episodes', { signal }));
    if (row.owner !== owner || !Array.isArray(row.items)) throw new ApiError('Episodes could not be loaded.');
    return row.items.map((value) => {
      const item = object(value);
      return {
        id: 'episode:' + text(item.id),
        movie: film(item.show, 'show'),
        episode: `S${item.seasonNumber} E${item.episodeNumber}`,
        watchedAt: text(item.watchedAt) || null,
        rating: number(item.rating),
        notes: '',
        watchedAtCinema: false,
        review: null,
      };
    });
  }
  async editMemory(
    uid: string,
    owner: string,
    id: string,
    patch: { recommended?:boolean|null; watchedAtCinema?:boolean; watchedAt?: string; rating?: number | null; notes?: string | null },
  ) {
    this.assertIdentity(uid);
    const saved = object(
      await this.request(`/users/${encodeURIComponent(owner)}/movie/watches/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),
    );
    if (saved.id !== id || saved.userId !== owner)
      throw new ApiError('Could not confirm this change. Refresh your diary.');
    return diaryEntry(saved);
  }
  async importViewedItem(uid: string, kind: MediaKind | "person", id: number, signal: AbortSignal) {
    this.assertIdentity(uid);
    const result = await this.request(`/users/me/catalogue/${kind}/${id}`, {
      method: "POST",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    this.clearPublicReads();
    return result;
  }
  async title(
    id: number,
    kind: MediaKind,
    signal?: AbortSignal,
    indexFor?: { uid: string; id: string } | null,
  ): Promise<Film> {
    if (kind === 'show' && indexFor !== undefined)
      return film(await this.showIndex(id, indexFor, signal), kind);
    return film(
      await this.request(
        kind === "movie"
          ? `/movies/id/${id}?includeReviews=false&includeTmdbRating=true`
          : `/shows/id/${id}?summary=true`,
        { public: true, signal },
      ),
      kind,
    );
  }
  async trailers(id: number, kind: MediaKind, signal: AbortSignal) {
    // The show's /trailers endpoint also scans every season. Use the series
    // catalogue to avoid fetching future seasons and revealing their storylines.
    const path = kind === 'show' ? `/shows/${id}/videos` : `/movies/${id}/trailers`;
    const result = await this.request(path, {public: true, signal});
    return list(kind === 'show' ? object(result).trailers : result);
  }
  async credits(id: number, kind: MediaKind, signal?: AbortSignal, preview = false) {
    const path = `/${kind === "movie" ? "movies" : "shows"}/${id}/credits`;
    const query = preview ? (kind === 'show' ? '?preview=true' : '?view=detail') : '';
    const raw = object(await this.collection(path + query, {public: true, signal},
      {fields: ['cast', 'crew', 'castMembers', 'crewMembers']}));
    const cast = castMembers(raw);
    const hasMoreCast = preview && kind === 'movie' && raw.hasMoreCast === true;
    const castCount = hasMoreCast ? undefined : number(raw.castCount) ?? cast.length;
    return { cast, directors: directorPeople(raw), castCount, hasMoreCast };
  }
  async guideReminders(uid: string, slug: string, signal?: AbortSignal) {
    this.assertIdentity(uid);
    const raw = object(await this.request('/shows/episode-reminders/' + encodeURIComponent(slug), { signal }));
    this.assertIdentity(uid);
    const invalid = new ApiError('Your reminders could not be loaded.');
    if (raw.slug !== slug || !Array.isArray(raw.reminders)) throw invalid;
    const active = new Map<number, Reminder>();
    for (const item of raw.reminders) {
      const {showId, mode, id} = object(item);
      if (typeof showId !== 'number' || !Number.isSafeInteger(showId) || showId < 1 || active.has(showId) ||
          typeof id !== 'string' || !id || (mode !== 'existing' && mode !== 'every' &&
          mode !== 'premiere' && mode !== 'complete')) throw invalid;
      active.set(showId, { showId, mode, id });
    }
    return active;
  }

  async setGuideReminder(uid: string, slug: string, showId: number, mode: ReminderMode | null, previousId: string | null): Promise<Reminder | null> {
    this.assertIdentity(uid);
    const raw = object(await this.request('/shows/episode-reminders/' + encodeURIComponent(slug) + '/' + showId,
      { method: 'PUT', body: {mode, previousId}, timeout: 15000 }));
    this.assertIdentity(uid);
    if (raw.slug !== slug || raw.showId !== showId || raw.mode !== mode ||
        (mode === null ? raw.id !== null : typeof raw.id !== 'string' || !raw.id))
      throw new ApiError('Your reminder could not be confirmed.');
    return mode && typeof raw.id === 'string' ? { showId, mode, id: raw.id } : null;
  }

  async readerVote(uid: string, slug: string, filmId?: string, signal?: AbortSignal): Promise<ReaderVote | null> {
    this.assertIdentity(uid);
    const raw = object(await this.request(`/users/me/picks/${encodeURIComponent(slug)}/poll`, {
      ...(filmId !== undefined && { method: 'PUT', body: {filmId} }), signal, timeout: 15000,
    }));
    this.assertIdentity(uid);
    if (raw.filmId === null && filmId === undefined) return null;
    const invalid = new ApiError('Your vote could not be confirmed.');
    if (typeof raw.filmId !== 'string' || (filmId !== undefined && raw.filmId !== filmId) ||
      typeof raw.totalVotes !== 'number' || !Number.isSafeInteger(raw.totalVotes) || raw.totalVotes < 1 ||
      !Array.isArray(raw.results) || raw.results.length < 2 || raw.results.length > 12) throw invalid;
    const seen = new Set<string>();
    const results = raw.results.map(row => {
      const {filmId, percentage} = object(row);
      if (typeof filmId !== 'string' || seen.has(filmId) || typeof percentage !== 'number' ||
        !Number.isInteger(percentage) || percentage < 0 || percentage > 100) throw invalid;
      seen.add(filmId);
      return {filmId, percentage};
    });
    if (!seen.has(raw.filmId) || results.reduce((sum, row) => sum + row.percentage, 0) !== 100) throw invalid;
    return {filmId: raw.filmId, totalVotes: raw.totalVotes, results};
  }

  async pickReaderDetails(uid: string, slug: string, signal?: AbortSignal): Promise<PickReaderDetails> {
    this.assertIdentity(uid);
    const raw = await this.request(`/users/me/picks/${encodeURIComponent(slug)}/ratings?include=latest-watch`, { signal });
    this.assertIdentity(uid);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new ApiError('Your ratings could not be loaded.');
    const scores: Record<string, number> = {};
    for (const [key, value] of Object.entries('ratings' in raw ? object(raw.ratings) : raw)) {
      if (!/^(movie|show):[1-9]\d*$/.test(key) || typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 10)
        throw new ApiError('Your ratings could not be loaded.');
      scores[key] = value;
    }
    const watches: Record<string, PickWatchMemory> = {};
    for (const [key, value] of Object.entries(object(object(raw).watches))) {
      if (!/^movie:[1-9]\d*$/.test(key) || !value || typeof value !== 'object') continue;
      const entry = object(value);
      watches[key] = {
        watchedAt: text(entry.watchedAt) || null, watchedAtCinema: entry.watchedAtCinema === true,
        notes: text(entry.notes), externalName: text(entry.externalName),
        companions: list(entry.companions).map(person).filter(friend => friend.id),
      };
    }
    return { ratings: scores, watches };
  }
  async watchCompanionChoices(uid: string, owner: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const raw = object(await this.collection(`/friends/${encodeURIComponent(owner)}`, {signal}, {fields: ['friendships'], pageSize: 500}));
    this.assertIdentity(uid);
    return list(raw.friendships).map(row => person(object(row).friend)).filter(friend => friend.id && friend.id !== owner);
  }
  async movieRating(uid: string, ownerId: string, movieId: number, signal?: AbortSignal): Promise<number | null> {
    this.assertIdentity(uid);
    const raw = await this.request(`/movies/${movieId}/user/rating`, { method: 'POST', body: { userId: ownerId }, signal });
    this.assertIdentity(uid);
    if (raw === null) return null;
    const row = object(raw), value = number(row.rating);
    if (row.userId !== ownerId || number(row.movieId) !== movieId || value === null || !Number.isInteger(value) || value < 1 || value > 10)
      throw new ApiError('Your rating could not be loaded. Please try again.');
    return value;
  }
  async showRating(uid: string, ownerId: string, showId: number, signal?: AbortSignal): Promise<ShowRatingValue> {
    this.assertIdentity(uid);
    const raw = await this.request(`/shows/${showId}/user/rating`, { method: 'POST', body: { userId: ownerId }, signal });
    this.assertIdentity(uid);
    if (raw === null) return { rating: null, recommendation: 'neutral' };
    const row = object(raw), value = number(row.rating), recommendation = row.recommendation ?? 'neutral';
    if (row.userId !== ownerId || number(row.showId) !== showId || value === null || value < 1 || value > 10 || !['recommend','neutral','avoid'].includes(String(recommendation)))
      throw new ApiError('Your rating could not be loaded. Please try again.');
    return { rating: value, recommendation: recommendation as ShowRatingValue['recommendation'] };
  }
  async rateShow(uid: string, ownerId: string, showId: number, rating: number, recommendation: ShowRatingValue['recommendation']) {
    this.assertIdentity(uid);
    if (!Number.isSafeInteger(showId) || showId < 1 || !Number.isInteger(rating) || rating < 1 || rating > 10 || !['recommend','neutral','avoid'].includes(recommendation))
      throw new ApiError('Choose a rating from 1 to 10.');
    await this.request(`/shows/${showId}/add/rating`, { method: 'POST', body: { userId: ownerId, rating, recommendation } });
    this.assertIdentity(uid);
  }
  async favouritePeople(ownerUid: string, ownerId: string, signal?: AbortSignal, targetId?: number) {
    this.assertIdentity(ownerUid);
    if (targetId !== undefined) {
      if (!validPersonId(targetId)) throw new ApiError('Choose a valid person.');
      try {
        const profile = object(await this.request(`/profiles/me?favouritePersonId=${targetId}`, {signal}));
        if ('personId' in profile || 'favourite' in profile) {
          if (profile.id !== ownerId || profile.personId !== targetId || typeof profile.favourite !== 'boolean')
            throw new ApiError('Your favourite people could not be loaded. Please try again.');
          return profile.favourite ? [{id: targetId}] : [];
        }
        // An older API may ignore the projection. Its capped preview can prove
        // membership, but a full preview cannot prove absence.
        if (profile.id !== ownerId || profile.relationship !== 'self' ||
          profile.detailsVisible !== true || !Array.isArray(profile.favouritePeople))
          throw new ApiError('Your favourite people could not be loaded. Please try again.');
        const people = profile.favouritePeople.map(value => {
          const id = number(object(value).id);
          if (!validPersonId(id)) throw new ApiError('Your favourite people could not be loaded. Please try again.');
          return {id};
        });
        if (people.length < 30 || people.some(person => person.id === targetId)) return people;
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    }
    // Older servers and requests for the complete set use the native contract.
    const raw = object(await this.collection(`/users/${encodeURIComponent(ownerId)}`, {signal}, {fields: ['favoritePeople'], library: true}));
    if (raw.id !== ownerId || raw.externalId !== ownerUid || !Array.isArray(raw.favoritePeople))
      throw new ApiError('Your favourite people could not be loaded. Please try again.');
    const people = raw.favoritePeople.map(value => {
      const row = object(value);
      const id = number(typeof value === 'number' ? value : row.personId ?? object(row.person).id ?? row.id);
      if (!validPersonId(id)) throw new ApiError('Your favourite people could not be loaded. Please try again.');
      return { id };
    });
    return [...new Map(people.map(person => [person.id, person])).values()];
  }
  async setPersonFavourite(ownerUid: string, ownerId: string, personId: number, enabled: boolean) {
    this.assertIdentity(ownerUid);
    if (!validPersonId(personId)) throw new ApiError('Choose a valid person.');
    const saved = object(await this.request(`/people/${personId}/favorite/${encodeURIComponent(ownerId)}`, {
      method: enabled ? 'POST' : 'DELETE', ...(enabled ? { body: {} } : {}),
    }));
    if (saved.userId !== ownerId || saved.personId !== personId || saved.favourite !== enabled)
      throw new ApiError('The favourite change could not be confirmed. Reload your favourites before trying again.');
    return saved.favourite ? [{ id: personId }] : [];
  }
  async searchCatalogue(query: string, scope: SearchScope = 'all', page = 1, signal?: AbortSignal) {
    if (!['all', 'movie', 'tv', 'person'].includes(scope) || !Number.isInteger(page) || page < 1 || page > 500)
      throw new ApiError('Choose a valid search type and page.');
    return catalogueSearchPage(await this.request(`/search?value=${encodeURIComponent(query)}&type=${scope}&page=${page}`,
      { public: true, signal }), scope, page);
  }
  async person(id: number, signal?: AbortSignal) {
    return talent(await this.request(`/people/${id}`, { public: true, signal }), id);
  }
  async personCredits(id: number, signal?: AbortSignal) {
    return talentCredits(await this.request(`/people/${id}/credits`, { public: true, signal }));
  }
  async images(id: number, kind: MediaKind, signal?: AbortSignal, view?: 'detail' | 'gallery') {
    const path = `/${kind === 'movie' ? 'movies' : 'shows'}/${id}/images`;
    const query = kind === 'movie' && view ? '?view=' + view : '';
    const raw = object(await this.collection(path + query, {public: true, signal},
      {fields: ['backdrops', 'posters', 'logos']}));
    const photos = titlePhotos(raw);
    // The API counts source entries, before duplicate or invalid paths are removed.
    const received = list(raw.backdrops).length + list(raw.posters).length;
    if (kind === 'movie' && view === 'detail')
      return { photos, incomplete: (number(raw.galleryCount) ?? 0) > received };
    return photos;
  }
  async movieFriendDetails(id: number, viewerUid: string, ownerId: string, signal: AbortSignal) {
    this.assertIdentity(viewerUid);
    const path = `/movies/id/${id}/friends-activity?userId=${encodeURIComponent(ownerId)}&view=detail`;
    let raw: unknown;
    try {
      raw = await this.collection(path, {signal}, {fields: ['items'], activity: true});
    } catch (error) {
      if (!(error instanceof ApiError && [404, 405].includes(error.status))) throw error;
    }
    this.assertIdentity(viewerUid);
    signal.throwIfAborted();
    const {items, reviewCount} = object(raw);
    if (Array.isArray(items)) {
      const opinions = movieActivityOpinions(items) ?? await this.titleFriends(id, 'movie', signal);
      return {opinions, reviewCount: validReviewCount(reviewCount)};
    }
    // Older servers return a bare activity list or do not expose this route.
    const [opinions, count] = await Promise.all([
      this.titleFriends(id, 'movie', signal),
      this.titleReviewCount(id, 'movie', viewerUid, signal).catch(() => null),
    ]);
    this.assertIdentity(viewerUid);
    return {opinions, reviewCount: count};
  }
  async titleFriends(id: number, kind: MediaKind, signal?: AbortSignal) {
    const raw =
      kind === "movie"
        ? object(
            await this.request(`/movies/${id}/friend-recommendation?includeActivity=true`, {
              signal,
            }),
          )
        : object(
            list(
              object(
                await this.request("/shows/friend-recommendations", {
                  method: "POST",
                  body: { showIds: [id] },
                  signal,
                }),
              ).items,
            )[0],
          );
    if (String(raw.showId ?? raw.movieId) !== String(id))
      throw new ApiError(
        "Friends’ opinions could not be loaded. Please try again.",
      );
    return friendOpinions(raw);
  }
  async titleReviewCount(id: number, kind: MediaKind, viewerUid: string, signal?: AbortSignal) {
    this.assertIdentity(viewerUid);
    const path = `/${kind === 'movie' ? 'movies' : 'shows'}/${id}/friend-summary?includeReviewCount=true`;
    const { reviewCount } = object(await this.request(path, { signal }));
    return validReviewCount(reviewCount);
  }
  async titleReviews(id: number, kind: MediaKind, viewerUid: string | null, signal?: AbortSignal, cursor?: string) {
    // Guests keep their separate, bounded public preview even with an active token.
    if (viewerUid) this.assertIdentity(viewerUid);
    const params = new URLSearchParams({page: 'true'});
    if (cursor) params.set('cursor', cursor);
    const path = viewerUid
      ? `/users/${kind.toUpperCase()}/${id}/reviews?${params}`
      : `/guest/titles/${kind}/${id}/reviews`;
    const raw = await this.request(path, {
      public: !viewerUid, signal: signal && AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    // Older servers ignore the paging parameters and return the complete array.
    if (Array.isArray(raw)) return raw.map(review).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const {items, total, nextCursor} = object(raw);
    if (!viewerUid || !Array.isArray(items) || items.some(item => !text(object(item).id)) ||
        (nextCursor !== null && (typeof nextCursor !== 'string' || !nextCursor.trim() || !items.length)) ||
        (!cursor && (typeof total !== 'number' || !Number.isSafeInteger(total) || total < items.length))) {
      throw new ApiError('Reviews could not be loaded. Please try again.');
    }
    return {items: items.map(review), total: typeof total === 'number' ? total : undefined,
      nextCursor: text(nextCursor) || null};
  }
  async search(query: string, signal?: AbortSignal) {
    const raw = object(
      await this.request(
        `/search?value=${encodeURIComponent(query)}&type=all&page=1`,
        { public: true, signal },
      ),
    );
    return list(raw.results ?? raw.movies)
      .filter((value) => {
        const row = object(value);
        return (
          row.media_type !== "person" &&
          row.mediaType !== "person" &&
          (row.title || row.name)
        );
      })
      .map((value) => {
        const row = object(value);
        return film(
          value,
          row.media_type === "tv" || row.mediaType === "tv" ? "show" : "movie",
        );
      });
  }
  async watchlist(owner: string, signal?: AbortSignal) {
    return watchlist(
      await this.collection(`/users/${encodeURIComponent(owner)}/watchlists`, {signal, timeout: 15000}, {fields: watchlistFields}),
    );
  }
  async watchlistDetails(uid: string, owner: string, signal?: AbortSignal) {
    return savedTitlePages(owner, async path => {
      this.assertIdentity(uid);
      signal?.throwIfAborted();
      const pageSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : undefined;
      const raw = await this.request(path, {signal:pageSignal});
      this.assertIdentity(uid);
      pageSignal?.throwIfAborted();
      return raw;
    });
  }
  async watchlistMatches(uid: string, titles: Film[], mood: string, avoid: string[], signal: AbortSignal) {
    const matches = new Map<string, WatchlistFit>();
    let limit = 25;
    for (let offset = 0; offset < titles.length;) {
      signal.throwIfAborted();
      this.assertIdentity(uid);
      const batch = titles.slice(offset, offset + limit);
      const body = {
        titles: batch.map(({id, kind}) => ({id, mediaType:kind})),
        mood, avoid, batch:true, includePossible:true, includeUnknownContent:false,
      };
      const result = object(await this.request('/recommendations/watchlist-fit', {method:'POST', body, signal}));
      this.assertIdentity(uid);
      signal.throwIfAborted();
      if (!Array.isArray(result.results)) throw new ApiError('Your matches could not be loaded.');
      const requested = new Set(batch.map(mediaKey));
      for (const row of result.results.map(object)) {
        if ((row.mediaType !== 'movie' && row.mediaType !== 'show') || !Number.isSafeInteger(row.id) ||
          row.eligible !== true || (row.tier !== 'match' && row.tier !== 'possible')) continue;
        const key = row.mediaType + ':' + row.id;
        if (!requested.has(key)) continue;
        if (avoid.length && (!Array.isArray(row.unknownAvoids) || row.unknownAvoids.length)) continue;
        const reasons = list(row.reasons).map(reason => text(reason).trim()).filter(Boolean);
        matches.set(key, {tier:row.tier, reasons});
      }
      offset += batch.length;
      limit = result.maxTitles === 100 ? 100 : 25;
    }
    return matches;
  }
  async watchSoon() {
    const raw = object(await this.collection('/users/me/watch-soon', {}, {fields: ['items'], pageSize: 500}));
    return list(raw.items).map((row) => film(object(row).movie));
  }
  diary(owner: string, latest?: false, signal?: AbortSignal): Promise<DiaryEntry[]>;
  diary(owner: string, latest: true, signal: AbortSignal): Promise<DiaryEntry[]>;
  diary(owner: string, latest: false, signal: AbortSignal, filters: DiaryFilters, cursor?: string): Promise<DiaryPageData | DiaryEntry[]>;
  async diary(owner: string, latest = false, signal = new AbortController().signal, filters?: DiaryFilters, cursor?: string) {
    if (!latest && !filters) {
      const raw = await this.request('/users/'+encodeURIComponent(owner)+'/movie/watches',{signal});
      return list(raw).filter(v => object(v).removed !== true && object(v).movie).map(entry => {
        const ownerId = object(entry).userId;
        if (ownerId && ownerId !== owner) throw new ApiError('Your diary could not be confirmed.');
        return diaryEntry(entry);
      });
    }
    if (filters) this.assertIdentity(filters.uid);
    const params = filters ? diaryParams(filters, cursor) : 'preview=latest';
    const raw = await this.request(`/users/${encodeURIComponent(owner)}/movie/watches?${params}`,
      {signal: AbortSignal.any([signal, AbortSignal.timeout(15000)])});
    if (filters) {
      this.assertIdentity(filters.uid);
      return parseDiaryPage(raw, owner, filters.scope, cursor);
    }
    return list(raw)
      .filter((v) => object(v).removed !== true && object(v).movie)
      .map(diaryEntry);
  }
  async diaryCalendar(uid: string, owner: string, month: string, query: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const params = new URLSearchParams({page:'true', month, summary:'true'});
    if (query) params.set('q', query);
    const raw = await this.request(`/users/${encodeURIComponent(owner)}/movie/watches?${params}`,
      {signal: AbortSignal.any([signal, AbortSignal.timeout(15000)])});
    this.assertIdentity(uid);
    return parseDiaryCalendar(raw, owner, month);
  }
  async watchedLibrary(uid: string, owner: string, filters: WatchedFilters, signal: AbortSignal, cursor?: string) {
    this.assertIdentity(uid);
    const resource = filters.kind === 'movie' ? 'movies' : 'shows';
    const params = new URLSearchParams({page: 'true', limit: '40', sort: filters.sort});
    if (filters.query.trim()) params.set('q', filters.query.trim());
    if (cursor) params.set('cursor', cursor);
    // Parse history only for members opening Watched. The module and data
    // can load concurrently without delaying the first request.
    const [data, {watchedPage}] = await Promise.all([
      this.request(`/users/${encodeURIComponent(owner)}/${resource}/watched?${params}`, {signal}),
      loadWatchedLibrary(),
    ]);
    this.assertIdentity(uid);
    return watchedPage(data, owner, filters.kind, cursor);
  }
  async movieWatchHistory(uid: string, owner: string, movieId: number, signal: AbortSignal) {
    this.assertIdentity(uid);
    const [data, {filmHistory}] = await Promise.all([
      this.collection(`/users/${encodeURIComponent(owner)}/movie/${movieId}/watches`, {signal}, {pageSize: 200}),
      loadWatchedLibrary(),
    ]);
    this.assertIdentity(uid);
    return filmHistory(data, owner, movieId);
  }
  async continued(owner: string, signal?: AbortSignal, limit: 1 | 4 = 1) {
    return list(
      await this.request(`/users/${encodeURIComponent(owner)}/shows/continue-watching?limit=${limit}`, { signal }),
    ).map(continued);
  }
  async communitySharing(signal?: AbortSignal) {
    const data = object(await this.request('/community/settings', {signal}));
    if (typeof data.communitySharing !== 'boolean') throw new ApiError('Sharing preference unavailable.');
    return data.communitySharing;
  }

  async setCommunitySharing(communitySharing: boolean) {
    const data = object(await this.request('/community/settings', {method: 'PUT', body: {communitySharing}}));
    if (data.communitySharing !== communitySharing) throw new ApiError('Sharing change could not be confirmed.');
    return communitySharing;
  }

  async aroundFlixie(signal?: AbortSignal) {
    const data = object(await this.request('/community/activity?audience=discover&limit=20', {signal}));
    return list(data.items).map(activity).filter(item =>
      item.person.id && item.film && opinionTypes.has(item.kind.replaceAll('_', '-')));
  }

  async activityReactions(targets: ReactionTarget[], signal?: AbortSignal) {
    const result = new Map<string, ReturnType<typeof reactionSummary>>();
    if (!targets.length) return result;
    const data = object(await this.request('/community/activity-state', {method: 'POST', body: {targets}, signal}));
    for (const raw of list(data.items)) {
      const row = object(raw);
      const target = targets.find(t => t.community === row.community && t.ownerId === row.ownerId &&
        t.activityType === row.activityType && t.activityId === row.activityId);
      if (target) result.set(reactionKey(target), reactionSummary(row.reactions));
    }
    return result;
  }

  async reactToActivity(target: ReactionTarget, reaction: string | null) {
    const {ownerId, activityType, activityId, community} = target;
    const owner = encodeURIComponent(ownerId);
    const path = community
      ? `/community/reactions/${owner}/${encodeURIComponent(activityType)}/${encodeURIComponent(activityId)}`
      : `/friends/activity-reactions/${owner}`;
    const result = await this.request(path, {method: 'PUT', body: {activityType, activityId, reaction}});
    return reactionSummary(result);
  }

  async friends(owner: string, limit: 3 | 20 = 20, signal?: AbortSignal) {
    return list(
      await this.request(
        `/friends/${encodeURIComponent(owner)}/activity-lists?days=14&limit=${limit}`, {signal},
      ),
    ).map(activity);
  }
  plans(signal?: AbortSignal, scope?: 'upcoming'): Promise<Plan[]>;
  plans(signal: AbortSignal, scope: Exclude<PlanScope, 'upcoming'>, cursor?: string): Promise<PlanPage | Plan[]>;
  async plans(signal?: AbortSignal, scope?: PlanScope, cursor?: string): Promise<PlanPage | Plan[]> {
    const uid = this.identity()?.uid;
    if (!uid) throw new SessionChanged();
    const params = new URLSearchParams();
    if (scope) params.set('scope', scope);
    if (scope === 'upcoming') {
      const now = new Date();
      params.set('today', [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-'));
    }
    const items = new Map<string, Plan>();
    const seen = new Set<string>();
    // Active plans are ranked together. Only read older plans on demand.
    // Older servers ignore scope, so exhaust their cursors before local filtering.
    do {
      this.assertIdentity(uid);
      if (cursor) { params.set('cursor',cursor); seen.add(cursor); }
      const raw = object(await this.request('/watch-plans' + (params.size ? '?' + params : ''), {
        signal: signal && AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      }));
      this.assertIdentity(uid);
      if (!Array.isArray(raw.plans) || (raw.scope != null && raw.scope !== scope) ||
        (raw.nextCursor != null && !text(raw.nextCursor))) throw Error('Invalid Watch Plan page.');
      for (const row of raw.plans) {
        const value = plan(row);
        items.set(value.id, value);
      }
      cursor = text(raw.nextCursor) || undefined;
      if (cursor && seen.has(cursor)) throw Error('Could not load the next Watch Plan page.');
      if (scope && scope !== 'upcoming' && raw.scope === scope && (scope !== 'active' || !cursor)) {
        return {items: [...items.values()], nextCursor: cursor ?? null};
      }
    } while (cursor);
    return [...items.values()];
  }
  async createWatchPlan(uid: string, ownerId: string, input: PlanCreateInput) {
    this.assertIdentity(uid);
    const raw = await this.request('/watch-plans', {method:'POST', body: input});
    if (!planReceiptMatches(raw, input, ownerId)) throw new ApiError('The saved plan could not be confirmed. Check Watch Plans, or retry the same invitation.', 0, 'PLAN_RECEIPT_MISSING');
    return plan(raw);
  }
  async saveWatchlistMovies(uid: string, owner: string, movieIds: number[]) {
    this.assertIdentity(uid);
    const requested = new Set(movieIds);
    if (!requested.size || requested.size > movieBatchSize ||
      movieIds.some(id => !Number.isSafeInteger(id) || id < 1 || id > 2147483647)) {
      throw new ApiError(`Choose up to ${movieBatchSize} valid films.`);
    }
    const receipt = object(await this.request(`/users/${encodeURIComponent(owner)}/movies/watchlist?receipt=true`, {
      method: 'POST', body: {movieIds: [...requested]},
    }));
    this.assertIdentity(uid);
    // Each requested ID must occur exactly once across the two outcomes.
    const invalid = new ApiError('The saved films could not be confirmed. Please try again.');
    if (!Array.isArray(receipt.saved) || !Array.isArray(receipt.failedMovieIds)) throw invalid;
    const confirmed = new Set<number>();
    for (const value of receipt.saved) {
      const row = object(value);
      if (row.userId !== owner || row.removed !== false || !text(row.id) ||
          typeof row.movieId !== 'number' || !requested.delete(row.movieId)) throw invalid;
      confirmed.add(row.movieId);
    }
    for (const id of receipt.failedMovieIds) {
      if (typeof id !== 'number' || !requested.delete(id)) throw invalid;
    }
    if (requested.size) throw invalid;
    return confirmed;
  }

  async watchlistMembership(uid: string, owner: string, signal?: AbortSignal) {
    this.assertIdentity(uid);
    const raw = object(await this.collection(`/users/${encodeURIComponent(owner)}/watchlists?membershipOnly=true`,
      {signal, timeout: 15000}, {fields: watchlistFields, pageSize: 5000}));
    this.assertIdentity(uid);
    const invalid = new ApiError('Your Watchlist could not be checked. Please try again.');
    if (raw.ownerId != null && raw.ownerId !== owner) throw invalid;
    const keys = new Set<string>();
    // Older servers ignore membershipOnly. Read their nested IDs without building Film objects.
    for (const kind of ['movie', 'show'] as const) {
      const rows = raw[`${kind}Watchlist`] ?? raw[`${kind}WatchlistWithWatchedStatus`];
      if (!Array.isArray(rows)) throw invalid;
      for (const value of rows) {
        const row = object(value);
        if (row.removed === true) continue;
        const nested = object(row[kind]).id;
        const id = row[`${kind}Id`] ?? nested;
        if ((row.userId != null && row.userId !== owner) || (nested != null && nested !== id) ||
            typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) throw invalid;
        keys.add(mediaKey({kind, id}));
      }
    }
    return keys;
  }

  async save(owner: string, title: Film, enabled: boolean) {
    return this.request(
      `/users/${encodeURIComponent(owner)}/${title.kind}/watchlist/${title.id}`,
      { method: enabled ? "POST" : "DELETE" },
    );
  }
  async priority(id: number, enabled: boolean) {
    return this.request(`/users/me/watch-soon/${id}`, {
      method: "PUT",
      body: { enabled },
    });
  }
  async log(
    owner: string,
    input: MovieWatchInput,
    draftId: string,
  ) {
    const raw = object(await this.request("/watch-requests/log-watch", {
      method: "POST",
      body: { ...input, draftId, userId: owner },
    }));
    if (!text(raw.id)) throw new ApiError("We could not confirm the saved watch. Check your diary before logging again.", 0, "WATCH_RECEIPT_MISSING");
    return { id: text(raw.id) };
  }
  async addMovieReview(owner: string, movieId: number, watchEntryId: string, input: MovieReviewInput) {
    return this.request("/users/add/MOVIE/review", {
      method: "POST",
      body: { review: { ...input, userId: owner, mediaId: movieId, watchEntryId, language: "en" } },
    });
  }
  async addShowReview(uid:string,owner:string,showId:number,input:MovieReviewInput) {
    this.assertIdentity(uid);
    const raw=object(await this.request('/users/add/SHOW/review',{method:'POST',body:{review:{...input,userId:owner,mediaId:showId,language:'en'}}}));
    this.assertIdentity(uid);
    if(!text(raw.id))throw new ApiError('We could not confirm your review. Check the show before submitting again.',0,'REVIEW_RECEIPT_MISSING');
    return raw;
  }
  async signupCountries(signal: AbortSignal) {
    const rows = await this.request('/utils/countries', {
      public: true, signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    const countries = list(rows).map(object).flatMap(row => {
      const id = number(row.id), name = text(row.name).trim();
      const code = text(row.abbreviation).trim().toUpperCase();
      if (!id || !Number.isSafeInteger(id) || id < 1 || !name || !/^[A-Z]{2}$/.test(code)) return [];
      return [{ id, name, region: code === 'UK' ? 'GB' : code }];
    });
    if (!countries.length) throw new ApiError('Countries could not be loaded.');
    return countries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }
  async streamingProviders(country: { id: number; region: string }, signal: AbortSignal) {
    const response = object(await this.request(`/utils/streaming-providers/${country.id}`, {
      public: true, signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
    }));
    if (response.countryId !== country.id || response.region !== country.region)
      throw new ApiError('Streaming services could not be verified for this country.');
    // The API has already ranked these for this country.
    const rows = list(response.watchProviders);
    const choices = savedProviders(response);
    const seen = new Set<number>();
    return choices.map((provider, index) => ({
      ...provider, logo: text(object(rows[index]).logoPath),
    })).filter(({id}) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }
  async providerChoices(countryCode: string, signal: AbortSignal) {
    const code = countryCode.trim().toUpperCase();
    const countries = await this.signupCountries(signal);
    const country = countries.find(c => c.region === (code === 'UK' ? 'GB' : code));
    if (!country) throw new ApiError('Streaming services could not be verified for this country.');
    return (await this.streamingProviders(country, signal)).map(({id, name}) => ({id, name}));
  }
  async saveProviders(uid:string,ownerId:string,ids:number[]) {
    this.assertIdentity(uid);
    if(ids.some(id=>!Number.isSafeInteger(id)||id<1))throw new ApiError('Choose valid streaming services.');
    const expected = [...new Set(ids)];
    if (expected.length > maxSavedProviders) throw new ApiError(`Choose up to ${maxSavedProviders} services.`);
    const receipt = object(await this.request(`/users/${encodeURIComponent(ownerId)}/watch-providers`, {
      method: 'PUT', body: {watchProviderIds: expected},
    }));
    if (!Array.isArray(receipt.watchProviders) || receipt.watchProviders.some(value => object(value).userId !== ownerId))
      throw new ApiError('Your services could not be confirmed. Reload them before trying again.');
    const saved = savedProviders({watchProviders: receipt.watchProviders.map(value => object(value).watchProvider)});
    if (saved.length !== expected.length || expected.some(id => !saved.some(p => p.id === id)))
      throw new ApiError('Your services could not be confirmed. Reload them before trying again.');
    return saved;
  }
  async savedProviders(owner: string, signal?: AbortSignal) {
    return savedProviders(await this.request(`/users/${encodeURIComponent(owner)}/watch-providers`, { signal }));
  }
  async cinemaStatus(id:number,region:string,signal?:AbortSignal) {
    return this.request(`/movies/${id}/cinema-status?region=${encodeURIComponent(region)}`, {public:true,signal});
  }
  async options(title: Film, country: string, signal?: AbortSignal) {
    return this.request(
      `/${title.kind === "movie" ? "movies" : "shows"}/${title.id}/${encodeURIComponent(country)}/watch/providers`,
      { public: true, signal },
    );
  }
  async pick(mood: string, maxMinutes: number | null) {
    const raw = object(
      await this.request("/recommendations/pick-for-us", {
        method: "POST",
        timeout: 65000,
        body: {
          mood,
          maxMinutes,
          venue: "streaming",
          watching: "together",
          openToRent: false,
          includePossible: true,
          allowRewatches: false,
          includeUnknownContent: false,
        },
      }),
    );
    return { choices: list(raw.choices).map(pick), message: text(raw.message) };
  }
  async pickerGroups(uid:string,ownerId:string,signal?:AbortSignal){
    this.assertIdentity(uid);
    return pickGroups(await this.collection(`/groups/user/${encodeURIComponent(ownerId)}?view=social`, {signal},
      {fields: ['groups','invites'], pageSize: 100, count: page => list(page.groups).length + list(page.invites).length}),ownerId);
  }
  async pickerGroupMembers(uid: string, ownerId: string, groupId: string, signal: AbortSignal) {
    this.assertIdentity(uid);
    const rows = await this.collection(`/groups/${encodeURIComponent(groupId)}/members`, {signal}, {pageSize: 500});
    this.assertIdentity(uid);
    return pickGroupMembers(rows, groupId, ownerId);
  }
  async pickForUs(uid:string,preferences:PickPreferences){
    this.assertIdentity(uid);
    return pickResults(await this.request('/recommendations/pick-for-us',{method:'POST',timeout:65000,body:pickRequest(preferences)}));
  }
  private showIndex(id: number, owner?: {uid: string; id: string} | null, signal?: AbortSignal) {
    if (owner) this.assertIdentity(owner.uid);
    const viewer = owner ? '&userId=' + encodeURIComponent(owner.id) : '';
    return this.request(`/shows/id/${id}?seasonIndex=true&includeFriendSummary=false&includeTrailers=false${viewer}`,
      {public: !owner, signal});
  }
  async seasons(id: number, owner?: {uid: string; id: string}, signal?: AbortSignal, index?: JsonObject) {
    if (owner) this.assertIdentity(owner.uid);
    return showSeasons(index ?? await this.showIndex(id, owner, signal), id);
  }
  async seasonEpisodes(id: number, season: ShowSeason, signal?: AbortSignal) {
    const raw = object(await this.request(`/shows/${id}/seasons/${season.number}`, {public:true, signal}));
    if (raw.showId !== id || raw.id !== season.id || raw.seasonNumber !== season.number ||
        !Array.isArray(raw.episodes) || raw.episodes.length !== season.episodeCount) {
      this.clearPublicReads();
      throw new ApiError('Season details changed. Please reload the seasons.');
    }
    // Only episode metadata is public. Progress comes from the active viewer's index.
    return showSeasons({id, seasons: [raw]}, id)[0].episodes;
  }
  async changeSeasonProgress(uid: string, owner: string, showId: number, change: SeasonProgressChange) {
    this.assertIdentity(uid);
    const {episodes, revision, through} = change;
    const ids = new Set(episodes.map(e => e.id));
    if (!episodes.length || episodes.length > (through ? maxCatchUpEpisodes : 1000) || ids.size !== episodes.length)
      throw new ApiError('This selection cannot be saved together. Update individual episodes instead.');
    const path = `/users/${encodeURIComponent(owner)}/shows/${showId}`;
    let result: JsonObject;
    if (through) {
      // The server verifies the entire inclusive range against the reviewed changes.
      const episodeIds = [...ids];
      const body = revision
        ? {action: 'undo', episodeIds, revision}
        : {action: 'mark', episodeIds, seasonNumber: through.season, episodeNumber: through.number, episodeId: through.id};
      result = object(await this.request(`${path}/episode-catch-up`, {method: 'POST', body, timeout: 45000}));
    } else {
      const body = revision
        ? {action:'undo', episodes, revision, restoreWatched:false}
        : {action:'mark', episodes, watchedAt:null};
      result = object(await this.request(`${path}/episodes/progress`, {method:'PATCH', body}));
    }
    this.assertIdentity(uid);
    const updated = result.episodeIds;
    const stamp = text(result.revision);
    if (!Array.isArray(updated) || updated.some(id => !ids.has(id)) || new Set(updated).size !== updated.length ||
      (!revision && (updated.length !== ids.size || !Number.isFinite(Date.parse(stamp)) || new Date(stamp).toISOString() !== stamp)))
      throw new ApiError('The episode update could not be confirmed. Refresh your progress before trying again.');
    return {episodeIds: updated as number[], revision: stamp};
  }
  async setEpisodeProgress(uid:string,owner:string,showId:number,episodeId:number,watched:boolean){
    this.assertIdentity(uid);
    if(!Number.isSafeInteger(showId)||showId<1||!Number.isSafeInteger(episodeId)||episodeId<1)throw new ApiError('Choose a valid episode.');
    const raw=object(await this.request(`/users/${encodeURIComponent(owner)}/shows/${showId}/episodes/${episodeId}/progress`,{method:'PATCH',body:{watched,recordWatchDate:false}})),progress=object(raw.progress);
    if(progress.userId!==owner||progress.showId!==showId||progress.episodeId!==episodeId||progress.watched!==watched)throw new ApiError('The episode update could not be confirmed. Reload the episode list before trying again.');
    return {watched};
  }
  async markEpisode(owner: string, showId: number, episodeId: number) {
    return this.request(
      `/users/${encodeURIComponent(owner)}/shows/${showId}/episodes/${episodeId}/progress`,
      {
        method: "PATCH",
        body: {
          watched: true,
          recordWatchDate: true,
          watchedAt: new Date().toISOString(),
        },
      },
    );
  }
  async usernameEmail(username: string, password: string, apiKey: string) {
    const row = object(
      await this.request("/auth/username-session", {
        public: true,
        method: "POST",
        body: { username, password, apiKey },
      }),
    );
    if (!text(row.email))
      throw new ApiError("Check your username and password.");
    return text(row.email);
  }
  async createProfile(data: JsonObject) {
    return this.request("/users/", { method: "POST", body: { ...data, signupPlatform: 'web' } });
  }
  async terms() {
    return object(await this.request("/users/me/terms"));
  }
  async acceptTerms(version: string) {
    return this.request("/users/me/terms", {
      method: "POST",
      body: { termsAccepted: true, version },
    });
  }
}
