import { film as makeFilm, type Film } from './models';
import { safeNext } from './routing';
import { websiteAnalytics, type SignupEvent, type SignupProperties } from '../websiteAnalytics';

export type SignupEntry = 'home' | 'catalog' | 'movie_detail' | 'show_detail' | 'picks_article' | 'picks_index' | 'navigation' | 'unknown';
export type AuthMethod = 'email' | 'google' | 'apple';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
type StoredFilm = Pick<Film, 'id' | 'kind' | 'title' | 'posterPath' | 'releaseDate'>;
export interface PendingSave {
  id: string;
  film: StoredFilm;
  entryPoint: SignupEntry;
  returnTo: string;
  expiresAt: number;
  owner: string | null;
  phase: 'ready' | 'saving' | 'failed';
  requiresConfirmation: boolean;
}
interface AuthAttempt { method: AuthMethod; mode: 'signup' | 'sign_in'; createdUid: string | null; expiresAt: number; started: boolean; intent?: 'log' }
interface SignupWindow { owner: string; expiresAt: number }
interface JourneyState {
  version: 1;
  entryPoint: SignupEntry;
  pending: PendingSave | null;
  auth: AuthAttempt | null;
  // Undefined before the first save, null after a TV-only save, then the
  // first film's public ID. This local comparison key never leaves the tab.
  firstSave: SignupWindow & { firstMovieId?: number | null } | null;
  firstLog: SignupWindow | null;
}
const key = 'flixie_signup_journey_v1';
const entries = new Set<SignupEntry>(['home','catalog','movie_detail','show_detail','picks_article','picks_index','navigation','unknown']);
const empty = (): JourneyState => ({ version: 1, entryPoint: 'unknown', pending: null, auth: null, firstSave: null, firstLog: null });
const day = 24 * 60 * 60 * 1000;
const ownerString = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 250;
export const signupOwner = (uid: string, id: string) => `${uid}:${id}`;
export const saveSignupHref = (film: Pick<Film,'id'|'kind'>, returnTo:string) =>
  `/app/join?next=${encodeURIComponent(safeNext(returnTo))}&save=${film.kind}:${film.id}`;
export function signupEntry(path: string): SignupEntry {
  const pathname = path.split(/[?#]/)[0];
  if (pathname === '/' || pathname === '/app/explore') return 'home';
  if (pathname === '/films' || pathname === '/app/search') return 'catalog';
  if (/^\/movies\/[1-9]\d*\/?$/.test(pathname)) return 'movie_detail';
  if (/^\/shows\/[1-9]\d*\/?$/.test(pathname)) return 'show_detail';
  if (pathname === '/picks') return 'picks_index';
  if (pathname === '/picks-reader') return 'picks_article';
  if (/^\/picks\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname)) return 'picks_article';
  return 'navigation';
}
function storedFilm(value: unknown): StoredFilm | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (!Number.isSafeInteger(row.id) || Number(row.id) < 1 || Number(row.id) > 2147483647 ||
      !['movie','show'].includes(String(row.kind)) || typeof row.title !== 'string' || !row.title.trim() || row.title.length > 1000) return null;
  const poster = typeof row.posterPath === 'string' ? row.posterPath : '';
  const safePoster = /^\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/.test(poster) ||
    /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/.test(poster) ||
    /^https?:\/\/(?:www\.flixie\.co\.uk|127\.0\.0\.1(?::\d+)?|localhost(?::\d+)?)\/picks\/posters\/[a-z0-9-]+\.jpg$/.test(poster);
  return { id: Number(row.id), kind: row.kind as Film['kind'], title: row.title, posterPath: safePoster ? poster : '', releaseDate: typeof row.releaseDate === 'string' ? row.releaseDate.slice(0,80) : '' };
}
export const pendingFilm = (pending: PendingSave): Film => makeFilm(pending.film, pending.film.kind);

/** One bounded, tab-local product intent. Consent never controls keeping a film. */
export class SignupJourney {
  private state: JourneyState = empty();
  // UI only, for the current signup session. Never persist this or use the
  // consent-gated firstSave analytics marker to decide what members see.
  private welcome?: {owner: string; expiresAt: number};
  private listeners = new Set<() => void>();
  constructor(private storage: Storage, private now = Date.now, private track: (event: SignupEvent, properties: SignupProperties) => void = (event, properties) => websiteAnalytics().capture(event, properties), private canMeasure=()=>typeof window!=='undefined'&&websiteAnalytics().choice==='accepted') {
    try {
      const raw = storage.getItem(key);
      if (!raw || raw.length > 12000) return;
      const value = JSON.parse(raw);
      if (value.version !== 1) return;
      if (entries.has(value.entryPoint)) this.state.entryPoint = value.entryPoint;
      const pending = value.pending, film = storedFilm(pending?.film);
      if (film && typeof pending.id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(pending.id) &&
          Number.isFinite(pending.expiresAt) && pending.expiresAt > now() && pending.expiresAt <= now() + 2*60*60*1000 &&
          entries.has(pending.entryPoint) && (pending.owner === null || ownerString(pending.owner)) &&
          typeof pending.returnTo === 'string' && pending.returnTo.length <= 1500 && safeNext(pending.returnTo) === pending.returnTo &&
          ['ready','saving','failed'].includes(pending.phase)) {
        this.state.pending = { id:pending.id, film, entryPoint:pending.entryPoint, returnTo:pending.returnTo, expiresAt:pending.expiresAt, owner:pending.owner, phase:pending.phase === 'saving' ? 'ready' : pending.phase, requiresConfirmation:pending.requiresConfirmation===true };
      }
      const auth = value.auth;
      if (auth && ['email','google','apple'].includes(auth.method) && ['signup','sign_in'].includes(auth.mode) &&
          auth.expiresAt > now() && auth.expiresAt <= now()+30*60*1000 && (auth.createdUid === null || ownerString(auth.createdUid))) {
        this.state.auth = { method:auth.method, mode:auth.mode, createdUid:auth.createdUid, expiresAt:auth.expiresAt, started:auth.started === true,
          ...(this.canMeasure() && auth.intent === 'log' && {intent:'log' as const}) };
      }
      if (!this.canMeasure()) return;
      const log = value.firstLog;
      if (log && ownerString(log.owner) && Number.isFinite(log.expiresAt) && log.expiresAt > now() && log.expiresAt <= now()+day)
        this.state.firstLog = {owner:log.owner, expiresAt:log.expiresAt};
      const first = value.firstSave;
      if (first && ownerString(first.owner) && Number.isFinite(first.expiresAt) && first.expiresAt > now() && first.expiresAt <= now()+day) {
        const id = first.firstMovieId;
        if (id === undefined || id === null || (Number.isSafeInteger(id) && id > 0 && id <= 2147483647))
          this.state.firstSave = {owner:first.owner, expiresAt:first.expiresAt, firstMovieId:id};
      }
    } catch { /* Corrupt or unavailable browser storage never prevents signup. */ }
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(next: JourneyState) {
    this.state = next;
    try { this.storage.setItem(key, JSON.stringify(next)); } catch { /* Memory-only continuation remains usable. */ }
    this.listeners.forEach(listener => listener());
  }
  metadata(): SignupProperties { return { entry_point: this.state.pending?.entryPoint ?? this.state.entryPoint, intent: this.state.pending ? 'save' : 'browse' }; }
  event(event: SignupEvent, properties: SignupProperties = {}) { this.track(event, { ...this.metadata(), ...properties }); }
  entry(entryPoint: SignupEntry, intent?: 'log') {
    this.update({ ...this.state, entryPoint });
    this.event('website_join_cta_clicked', intent === 'log' ? {action:'log_and_rate', intent} :
      { action: this.state.pending ? 'watchlist_add' : 'join' });
  }
  select(film: Film, entryPoint: SignupEntry, returnTo: string, requiresConfirmation=false) {
    const value = storedFilm(film);
    if (!value) return;
    const target=safeNext(returnTo);
    const pending: PendingSave = { id: crypto.randomUUID(), film:value, entryPoint, returnTo:target.length<=1500?target:'/app', expiresAt:this.now()+2*60*60*1000, owner:null, phase:'ready', requiresConfirmation };
    this.update({ ...this.state, pending, entryPoint });
    if(!requiresConfirmation)this.event('website_join_cta_clicked', { action:'watchlist_add' });
  }
  confirmSelection() { if(this.state.pending?.requiresConfirmation)this.update({...this.state,pending:{...this.state.pending,requiresConfirmation:false}}); }
  clear() { this.update({ ...this.state, pending:null }); }
  beginAuth(method: AuthMethod, mode: AuthAttempt['mode'], intent?: 'log') {
    // The visible auth form names this film and its submit button explicitly saves it.
    this.confirmSelection();
    const old = this.state.auth?.method === method && this.state.auth.expiresAt > this.now() ? this.state.auth : null;
    const started = old?.started ?? false;
    const auth: AuthAttempt = { method, mode, createdUid:old?.createdUid ?? null, expiresAt:this.now()+30*60*1000,
      started:mode === 'signup' || started, ...(intent && this.canMeasure() && {intent}) };
    this.update({ ...this.state, auth });
    if (mode === 'signup' && !started) this.event('website_signup_started', { auth_method:method, ...(auth.intent && {intent:auth.intent}) });
  }
  profileCreated(uid: string) { if (this.state.auth) this.update({ ...this.state, auth:{ ...this.state.auth, createdUid:uid } }); }
  authFailed() { if (!this.state.auth?.createdUid) this.update({ ...this.state, auth:null }); }
  profileReady(uid: string, id: string) {
    const auth = this.state.auth;
    if (!auth || auth.expiresAt <= this.now()) return;
    const owner = signupOwner(uid,id), created = auth.createdUid === uid;
    if (auth.createdUid && !created) { this.signOut(); return; }
    this.welcome = created ? {owner, expiresAt:this.now()+day} : undefined;
    this.event(created ? 'website_signup_completed' : 'website_signin_completed',
      { auth_method:auth.method, ...(auth.intent && {intent:auth.intent}) });
    const allowed = this.canMeasure();
    const marker = created && allowed ? {owner, expiresAt:this.now()+day} : null;
    const retain = !created && allowed;
    this.update({ ...this.state, auth:null,
      firstSave:retain && this.state.firstSave?.owner === owner ? this.state.firstSave : marker,
      firstLog:retain && this.state.firstLog?.owner === owner ? this.state.firstLog : marker });
  }
  stopMeasuring() {
    if (this.state.firstSave || this.state.firstLog || this.state.auth?.intent) {
      const auth = this.state.auth;
      this.update({...this.state, firstSave:null, firstLog:null, auth:auth && {...auth, intent:undefined}});
    }
  }
  takeFirstSaveWelcome(owner: string) {
    if (this.welcome?.owner !== owner) return false;
    const active = this.welcome.expiresAt > this.now();
    this.welcome = undefined;
    return active;
  }
  signOut() {
    this.welcome = undefined;
    this.update({ ...this.state, auth:null, pending:this.state.pending?.owner ? null : this.state.pending, firstSave:null, firstLog:null });
  }
  identityChanged(uid: string | null) {
    if (!uid || !this.welcome?.owner.startsWith(uid+':')) this.welcome = undefined;
    const owner = this.state.pending?.owner;
    if (owner && (!uid || !owner.startsWith(uid+':'))) this.update({ ...this.state, pending:null, firstSave:null, firstLog:null });
    else if ([this.state.firstSave,this.state.firstLog].some(marker => marker && (!uid || !marker.owner.startsWith(uid+':')))) this.stopMeasuring();
  }
  claim(owner: string): PendingSave | null {
    const pending = this.state.pending;
    if (!pending) return null;
    if (pending.expiresAt <= this.now() || pending.owner && pending.owner !== owner) { this.clear(); return null; }
    if (pending.phase !== 'ready' || pending.requiresConfirmation) return null;
    const claimed = { ...pending, owner, phase:'saving' as const };
    this.update({ ...this.state, pending:claimed });
    return claimed;
  }
  failed(id: string, owner: string) {
    if (this.state.pending?.id !== id || this.state.pending.owner !== owner) return;
    this.event('website_intent_failed', { action:'watchlist_add', reason:'save_failed' });
    this.update({ ...this.state, pending:{ ...this.state.pending, phase:'failed' } });
  }
  retry() { if (this.state.pending?.phase === 'failed') this.update({ ...this.state, pending:{ ...this.state.pending, phase:'ready' } }); }
  saved(id: string, owner: string, alreadySaved = false): boolean {
    if (this.state.pending?.id !== id || this.state.pending.owner !== owner) return false;
    this.event('website_intent_completed', { action:'watchlist_add', outcome:alreadySaved ? 'already_saved' : 'saved' });
    if (!alreadySaved) this.recordSave(owner, this.state.pending.film);
    this.clear(); return true;
  }
  // A diary entry and a Watchlist save are independent, in either order.
  recordLog(owner: string) {
    const first = this.state.firstLog;
    if (!first || first.owner !== owner) return;
    if (!this.canMeasure() || first.expiresAt <= this.now()) {
      this.stopMeasuring();
      return;
    }
    this.update({...this.state, firstLog:null});
    this.track('website_first_film_logged', {});
  }
  recordSave(owner: string, item: Pick<Film, 'kind' | 'id'>) {
    const first = this.state.firstSave;
    if (!first || first.owner !== owner) return;
    if (!this.canMeasure() || first.expiresAt <= this.now()) {
      this.stopMeasuring();
      return;
    }
    if (first.firstMovieId === undefined) this.event('website_first_action_completed', {action:'watchlist_add'});
    if (item.kind === 'movie' && first.firstMovieId != null) {
      if (item.id === first.firstMovieId) return;
      this.track('website_second_distinct_film_saved', {});
      this.update({...this.state, firstSave:null});
    } else if (item.kind === 'movie' || first.firstMovieId === undefined) {
      this.update({...this.state, firstSave:{...first, firstMovieId:item.kind === 'movie' ? item.id : null}});
    }
  }
}
let ownerWindow: Window | undefined, instance: SignupJourney | undefined;
export function signupJourney(): SignupJourney {
  if (typeof window === 'undefined') return new SignupJourney({ getItem:()=>null, setItem:()=>{}, removeItem:()=>{} });
  if (!instance || ownerWindow !== window) {
    ownerWindow = window;
    let storage: Storage;
    try { storage=window.sessionStorage; } catch { storage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}}; }
    instance = new SignupJourney(storage);
  }
  return instance;
}
