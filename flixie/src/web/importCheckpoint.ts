import { list, object, text } from './models';
import type { Preview } from './libraryTransfer';
export type ImportCheckpoint = { rows: Preview[]; ratings: boolean; watch: boolean };
const key = (owner: string) => 'flixie:import:v1:' + owner;
export function forgetImport(owner: string) {
  try {
    sessionStorage.removeItem(key(owner));
    localStorage.removeItem(key(owner));
  } catch {}
}
export function saveImport(owner: string, state: ImportCheckpoint, remember: boolean) {
  try {
    if (!state.rows.length) {
      forgetImport(owner);
      return true;
    }
    const k = key(owner);
    if (!remember) localStorage.removeItem(k);
    const value = JSON.stringify({ ...state, owner, expires: Date.now() + 7 * 86400000 });
    (remember ? localStorage : sessionStorage).setItem(k, value);
    if (remember) sessionStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}
export function restoreImport(owner: string) {
  try {
    const saved = localStorage.getItem(key(owner)),
      raw = object(JSON.parse(saved || sessionStorage.getItem(key(owner)) || 'null'));
    if (raw.owner !== owner || !(Number(raw.expires) > Date.now())) {
      forgetImport(owner);
      return null;
    }
    const rows = list(raw.rows);
    if (
      !rows.length ||
      rows.some((value) => {
        const row = object(value),
          match = object(row.match);
        return (
          !text(row.title) ||
          !['movie', 'show'].includes(text(row.mediaType)) ||
          typeof row.watchlist !== 'boolean' ||
          (row.rating != null &&
            (!Number.isInteger(row.rating) || Number(row.rating) < 1 || Number(row.rating) > 10)) ||
          (row.match &&
            (!Number.isSafeInteger(match.id) ||
              Number(match.id) < 1 ||
              match.mediaType !== row.mediaType ||
              !text(match.title)))
        );
      })
    )
      return null;
    return {
      rows: rows as Preview[],
      ratings: raw.ratings === true,
      watch: raw.watch === true,
      remember: !!saved,
    };
  } catch {
    return null;
  }
}
