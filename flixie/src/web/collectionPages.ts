import {object, type JsonObject} from './models';

export const watchlistFields = [
  'movieWatchlistWithWatchedStatus', 'showWatchlistWithWatchedStatus',
  'movieWatchlist', 'showWatchlist',
];

export interface CollectionSpec {
  fields?: string[];
  // Only use a fixed size for routes without a continuation field.
  pageSize?: number;
  count?: (page: JsonObject) => number;
  library?: boolean;
  activity?: boolean;
  allowEmpty?: boolean;
}

const incomplete = () => new Error('The full collection could not be loaded. Please try again.');

function advance(value: unknown, current: number) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= current) throw incomplete();
  return value;
}

// Assemble locally. A failed, aborted or malformed continuation must not put a
// partial list into the member cache or turn a saved title into an unsaved one.
export async function collectionPages(
  path: string, read: (url: string) => Promise<unknown>, spec: CollectionSpec, initial?: unknown,
): Promise<unknown> {
  const {pageSize, fields = []} = spec;
  let offset = 0, listOffset = 0;
  let first: JsonObject | undefined;
  let selected: string[] = [];
  let array = false;
  const rows: unknown[] = [];
  let previous: unknown;
  for (;;) {
    const params = new URLSearchParams();
    if (offset) params.set('offset', String(offset));
    if (listOffset) params.set('listOffset', String(listOffset));
    const url = params.size ? path + (path.includes('?') ? '&' : '?') + params : path;
    const raw = !first && initial !== undefined ? initial : await read(url);
    const page = object(raw);
    const keys = fields.filter(key => Array.isArray(page[key]));
    const size = Array.isArray(raw) ? raw.length : spec.count?.(page) ??
      Math.max(0, ...keys.map(key => (page[key] as unknown[]).length));
    const next = page[spec.library ? 'nextLibraryOffset' : 'nextOffset'];
    const lists = spec.activity ? page.nextListOffset : null;
    const more = next != null || lists != null || size === pageSize;
    if (!first) {
      if (!more) return raw;
      array = Array.isArray(raw);
      if (!array && !keys.length) throw incomplete();
      selected = keys;
      first = {...page};
      for (const key of selected) first[key] = [];
      delete first.nextOffset;
      delete first.nextListOffset;
      delete first.nextLibraryOffset;
    } else {
      if (array !== Array.isArray(raw) || keys.length !== selected.length ||
          keys.some((key, i) => key !== selected[i])) throw incomplete();
      for (const key of ['ownerId', 'id', 'externalId', 'galleryCount', 'detailsIncluded']) {
        if (page[key] !== first[key]) throw incomplete();
      }
      // Older deployments ignore offset. Only a repeated first fixed-size
      // response is a valid fallback. Never append it twice.
      if (pageSize && size === pageSize && JSON.stringify(previous) === JSON.stringify(raw)) {
        if (offset === pageSize && next == null) break;
        throw incomplete();
      }
    }
    if (Array.isArray(raw)) {
      for (const item of raw) rows.push(item);
    } else {
      for (const key of selected) {
        const items = first[key] as unknown[];
        for (const item of page[key] as unknown[]) items.push(item);
      }
    }
    if (!more) break;
    if (lists != null) {
      if (next != null || !size) throw incomplete();
      listOffset = advance(lists, listOffset);
    } else {
      // A friendship window can contain no visible actions. A library
      // page can have no more favourite people while other arrays continue.
      if (!size && !spec.activity && !spec.library && !spec.allowEmpty) throw incomplete();
      offset = next != null ? advance(next, offset) : offset + pageSize!;
      listOffset = 0;
    }
    previous = raw;
  }
  return array ? rows : first;
}
