import type { Film } from '../web/models';
import { movieBatchSize, type FlixieApi } from '../web/api';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type ArticleChoice = 'skip' | 'watchlist' | 'watched';
export interface ArticleRow { key: string; choice: ArticleChoice; rating: number | null; draftId: string; done: boolean; attempted: boolean }
export interface ArticleDraft { rows: ArticleRow[]; owner: string | null; expiresAt: number }
export const articleFilmKey = (film: Pick<Film, 'id' | 'kind'>) => `${film.kind}:${film.id}`;
const twoHours = 2 * 60 * 60 * 1000;
const maxConcurrentWrites = 3;
const memory = new WeakMap<Window, Map<string, string>>();
export function articleStorage(): Storage {
  if (typeof window === 'undefined') return { getItem: () => null, setItem() {}, removeItem() {} };
  let fallback = memory.get(window);
  if (!fallback) { fallback = new Map(); memory.set(window, fallback); }
  return {
    getItem(key) { try { return fallback!.get(key) ?? window.sessionStorage.getItem(key) ?? null; } catch { return fallback!.get(key) ?? null; } },
    setItem(key, value) { fallback!.set(key, value); try { window.sessionStorage.setItem(key, value); } catch { /* Product state still survives closing the dialog. */ } },
    removeItem(key) { fallback!.delete(key); try { window.sessionStorage.removeItem(key); } catch { /* Memory cleared. */ } },
  };
}
/** Discard account-bound choices on logout, including when the picker is closed. */
export function clearArticleSelectionsForIdentity(uid: string | null) {
  if (typeof window === 'undefined') return;
  const storage = articleStorage(), keys = new Set(memory.get(window)?.keys() ?? []);
  try { for (let i=0;i<window.sessionStorage.length;i++) { const key=window.sessionStorage.key(i); if (key) keys.add(key); } } catch { /* Memory-only storage remains supported. */ }
  for (const key of keys) {
    if (!key.startsWith('flixie_article_selection_v1:')) continue;
    try {
      const raw = storage.getItem(key);
      if (!raw || raw.length > 64000) { storage.removeItem(key); continue; }
      const value = JSON.parse(raw), owner = value?.owner;
      if (typeof owner === 'string' && (!uid || owner.slice(0,owner.lastIndexOf(':')) !== uid)) storage.removeItem(key);
    } catch { storage.removeItem(key); }
  }
}

export class ArticleSelection {
  private state: ArticleDraft;
  private listeners = new Set<() => void>();
  private saving = false;
  private storageKey: string;
  constructor(readonly films: Film[], slug: string, private storage: Storage = articleStorage(), private now = Date.now) {
    this.films = [...new Map(films.map(f => [articleFilmKey(f), f])).values()];
    this.storageKey = `flixie_article_selection_v1:${slug}`;
    this.state = this.fresh();
    try {
      const raw = storage.getItem(this.storageKey);
      if (raw && raw.length <= 64000) {
        const value = JSON.parse(raw);
        if (value.version === 1 && value.expiresAt > now() && value.expiresAt <= now() + twoHours &&
            (value.owner === null || typeof value.owner === 'string' && value.owner.length > 0 && value.owner.length < 510) && Array.isArray(value.rows)) {
          const used = new Set<string>();
          this.state = { owner: value.owner, expiresAt: value.expiresAt, rows: this.state.rows.map(row => {
            const saved = value.rows.find((v: unknown) => v && typeof v === 'object' && 'key' in v && v.key === row.key);
            const film = films.find(f => articleFilmKey(f) === row.key)!;
            if (!saved || used.has(saved.key) || !['skip','watchlist','watched'].includes(saved.choice) ||
                saved.choice === 'watched' && film.kind !== 'movie' ||
                saved.rating !== null && (!Number.isInteger(saved.rating) || saved.rating < 1 || saved.rating > 10) ||
                typeof saved.draftId !== 'string' || !/^[a-f0-9-]{36}$/i.test(saved.draftId) || typeof saved.done !== 'boolean') return row;
            used.add(saved.key);
            return { ...row, choice: saved.choice, rating: saved.choice === 'watched' ? saved.rating : null, draftId: saved.draftId, done: saved.done, attempted: saved.attempted === true };
          }) };
        }
      }
    } catch { /* Invalid state never blocks public reading or signup. */ }
  }
  private fresh(): ArticleDraft { return { owner: null, expiresAt: this.now() + twoHours,
    rows: this.films.map(film => ({ key: articleFilmKey(film), choice: 'skip', rating: null, draftId: crypto.randomUUID(), done: false, attempted: false })) }; }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(state: ArticleDraft) {
    this.state = state;
    try { this.storage.setItem(this.storageKey, JSON.stringify({ version: 1, ...state })); } catch { /* Optional storage must not block the task. */ }
    this.listeners.forEach(fn => fn());
  }
  alignOwner(owner: string | null) { if (this.state.owner && this.state.owner !== owner) this.update(this.fresh()); }
  expire() { if (!this.saving && this.state.expiresAt <= this.now()) this.update(this.fresh()); }
  choose(key: string, choice: ArticleChoice, rating: number | null = null) {
    if (this.saving) return;
    const film = this.films.find(f => articleFilmKey(f) === key);
    if (!film || choice === 'watched' && film.kind !== 'movie' || rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 10)) return;
    this.update({ ...this.state, rows: this.state.rows.map(row => row.key === key && !row.done && !row.attempted ?
      { ...row, choice, rating: choice === 'watched' ? rating : null } : row) });
  }
  selectAll() { if (!this.saving) this.update({ ...this.state, rows: this.state.rows.map(row => row.done || row.choice !== 'skip' ? row : { ...row, choice: 'watchlist' }) }); }
  clear() { if (!this.saving) this.update({ ...this.state, rows: this.state.rows.map(row => row.done || row.attempted ? row : { ...row, choice: 'skip', rating: null }) }); }
  async save({ api, uid, owner, isCurrent, saved, watched }: {
    api: Pick<FlixieApi, 'assertIdentity' | 'save' | 'log' | 'saveWatchlistMovies' | 'savedMovieIds'>; uid: string; owner: string;
    isCurrent: () => boolean; saved: ReadonlySet<string>; watched: ReadonlySet<string>;
  }) {
    if (this.saving) return;
    const actor = `${uid}:${owner}`;
    const check = () => { api.assertIdentity(uid); if (!isCurrent() || this.state.owner !== actor) throw Error('Your account changed. Reopen your selections.'); };
    if (!isCurrent() || this.state.owner && this.state.owner !== actor) throw Error('Your account changed. Reopen your selections.');
    if (this.state.expiresAt <= this.now()) { this.expire(); throw Error('Your selection expired. Choose the films again.'); }
    this.saving = true;
    this.update({ ...this.state, owner: actor });
    try {
      const byKey = new Map(this.films.map(film => [articleFilmKey(film), film]));
      const pending = this.state.rows.filter(row => !row.done && row.choice !== 'skip');
      const isMovieSave = (row: ArticleRow) => row.choice === 'watchlist' && byKey.get(row.key)!.kind === 'movie';
      const singles = pending.filter(row => !isMovieSave(row));
      const movies = pending.filter(isMovieSave);
      // An interrupted POST may already have committed. Reconcile only on explicit retry,
      // including a retry from a restored draft. Never blindly replay the selection.
      const existing = new Set<string>();
      check();
      const membership = movies.some(row => row.attempted) ? await api.savedMovieIds(uid, owner) : null;
      check();
      for (const row of movies) {
        if (membership ? membership.has(byKey.get(row.key)!.id) : saved.has(row.key)) existing.add(row.key);
      }
      if (existing.size) {
        this.update({ ...this.state, rows: this.state.rows.map(row =>
          existing.has(row.key) ? { ...row, done: true } : row) });
      }
      const additions = movies.filter(row => !existing.has(row.key));
      const saveMovies = async (batch: ArticleRow[]) => {
        check();
        const keys = new Set(batch.map(row => row.key));
        this.update({ ...this.state, rows: this.state.rows.map(r => keys.has(r.key) ? { ...r, attempted: true } : r) });
        const confirmed = await api.saveWatchlistMovies(uid, owner, batch.map(row => byKey.get(row.key)!.id));
        check();
        this.update({ ...this.state, rows: this.state.rows.map(row => {
          if (!keys.has(row.key)) return row;
          const done = confirmed.has(byKey.get(row.key)!.id);
          return { ...row, done, attempted: done };
        }) });
        if (confirmed.size !== batch.length) throw Error('Some films could not be saved.');
      };
      const saveRow = async (row: ArticleRow) => {
        check();
        const film = byKey.get(row.key)!;
        this.update({ ...this.state, rows: this.state.rows.map(r => r.key === row.key ? { ...r, attempted: true } : r) });
        if (row.choice === 'watchlist') {
          if (!saved.has(row.key)) await api.save(owner, film, true);
        } else if (!watched.has(row.key)) {
          const receipt = await api.log(owner, { movieId: film.id, watchedAt: null,
            rating: row.rating, recommended: null, notes: '', watchedAtCinema: false }, row.draftId);
          if (!receipt.id) throw Error('Your watch could not be confirmed. Try again.');
        }
        check();
        this.update({ ...this.state, rows: this.state.rows.map(r => r.key === row.key ? { ...r, done: true } : r) });
      };
      // Keep movie pages sequential and let independent watch logs and TV saves share the remaining slots.
      while (singles.length || additions.length) {
        const batch = additions.splice(0, movieBatchSize);
        const writes = singles.splice(0, maxConcurrentWrites - (batch.length ? 1 : 0)).map(saveRow);
        if (batch.length) writes.push(saveMovies(batch));
        const results = await Promise.allSettled(writes);
        const failure = results.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
      }
    } finally { this.saving = false; }
  }
}
