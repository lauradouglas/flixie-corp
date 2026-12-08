import { film, imageUrl, list, number, object, text, type Film } from './models';
import { validPersonId } from './personDetails';
import { preferredPersonPortrait } from './personPortraits';

export type SearchScope = 'all' | 'movie' | 'tv' | 'person';
export interface SearchTalent {
  kind: 'person'; id: number; name: string; portrait: string; department: string; knownFor: string[];
}
export type CatalogueResult = Film | SearchTalent;
export interface CatalogueSearchPage { items: CatalogueResult[]; page: number; totalPages: number }

export function catalogueSearchPage(value: unknown, scope: SearchScope, page: number): CatalogueSearchPage {
  const raw = object(value);
  if (!Array.isArray(raw.results) || (raw.page !== undefined && raw.page !== page))
    throw new Error('Search results could not be loaded. Please try again.');
  const seen = new Set<string>();
  const items: CatalogueResult[] = [];
  for (const value of raw.results) {
    const row = object(value), id = number(row.id), type = text(row.media_type ?? row.mediaType);
    if (!validPersonId(id) || row.adult === true || !['movie', 'tv', 'person'].includes(type) || (scope !== 'all' && scope !== type)) continue;
    const key = `${type}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (type === 'person') {
      const name = text(row.name).trim();
      if (!name) continue;
      const portrait = preferredPersonPortrait(id, text(row.profileImgUrl ?? row.profile_path));
      items.push({ kind: 'person', id, name, portrait: imageUrl(portrait) ? portrait : '',
        department: text(row.known_for_department ?? row.department),
        knownFor: list(row.known_for).filter(value => object(value).adult !== true)
          .map(value => text(object(value).title ?? object(value).name).trim()).filter(Boolean).slice(0, 3) });
    } else if (text(row.title ?? row.name).trim()) {
      items.push(film(value, type === 'tv' ? 'show' : 'movie'));
    }
  }
  const totalPages = number(raw.totalPages ?? raw.total_pages);
  return { items, page, totalPages: totalPages !== null && Number.isInteger(totalPages) ? Math.max(page, Math.min(totalPages, 500)) : page };
}
