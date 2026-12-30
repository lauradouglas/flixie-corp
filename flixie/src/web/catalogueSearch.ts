import { film, imageUrl, list, number, object, text, type Film } from './models';
import { validPersonId, type TalentCredits } from './personDetails';
import { preferredPersonPortrait } from './personPortraits';

export type SearchScope = 'all' | 'movie' | 'tv' | 'person';
export interface SearchTalent {
  kind: 'person';
  id: number;
  name: string;
  portrait: string;
  department: string;
  knownFor: string[];
  knownForOverviews?: Record<string, string>;
}
export type CatalogueResult = Film | SearchTalent;
export interface CatalogueSearchPage {
  items: CatalogueResult[];
  page: number;
  totalPages: number;
}

export function catalogueSearchPage(value: unknown, scope: SearchScope, page: number): CatalogueSearchPage {
  const raw = object(value);
  if (!Array.isArray(raw.results) || (raw.page !== undefined && raw.page !== page))
    throw new Error('Search results could not be loaded. Please try again.');
  const seen = new Set<string>();
  const items: CatalogueResult[] = [];
  for (const value of raw.results) {
    const row = object(value),
      id = number(row.id),
      type = text(row.media_type ?? row.mediaType);
    if (
      !validPersonId(id) ||
      row.adult === true ||
      !['movie', 'tv', 'person'].includes(type) ||
      (scope !== 'all' && scope !== type)
    )
      continue;
    const key = `${type}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (type === 'person') {
      const name = text(row.name).trim();
      if (!name) continue;
      const portrait = preferredPersonPortrait(id, text(row.profileImgUrl ?? row.profile_path));
      const overviews: Record<string, string> = {};
      for (const item of list(row.known_for)) {
        const credit = object(item);
        if (
          credit.adult === true ||
          !validPersonId(credit.id) ||
          !['movie', 'tv'].includes(text(credit.media_type))
        )
          continue;
        overviews[(credit.media_type === 'tv' ? 'show:' : 'movie:') + credit.id] = text(credit.overview);
      }
      items.push({
        knownForOverviews: overviews,
        kind: 'person',
        id,
        name,
        portrait: imageUrl(portrait) ? portrait : '',
        department: text(row.known_for_department ?? row.department),
        knownFor: list(row.known_for)
          .filter((value) => object(value).adult !== true)
          .map((value) => text(object(value).title ?? object(value).name).trim())
          .filter(Boolean)
          .slice(0, 3),
      });
    } else if (text(row.title ?? row.name).trim()) {
      items.push(film(value, type === 'tv' ? 'show' : 'movie'));
    }
  }
  const totalPages = number(raw.totalPages ?? raw.total_pages);
  return {
    items,
    page,
    totalPages:
      totalPages !== null && Number.isInteger(totalPages) ? Math.max(page, Math.min(totalPages, 500)) : page,
  };
}

// Match the app's All search. A surname is only unambiguous at the top.
export function featuredPerson(query: string, results: CatalogueResult[]) {
  const term = query.trim().toLowerCase();
  if (term.length < 3) return;
  const exact = results.find(
    (item): item is SearchTalent => item.kind === 'person' && item.name.trim().toLowerCase() === term,
  );
  if (exact) return exact;
  const first = results[0];
  if (
    term.length >= 4 &&
    first?.kind === 'person' &&
    first.name.trim().toLowerCase().split(/\s+/).at(-1) === term
  )
    return first;
}

export function searchCredits(person: SearchTalent, credits: TalentCredits, direct: CatalogueResult[]) {
  const directing = person.department.toLowerCase() === 'directing';
  const hasCast = credits.all.some((item) => item.acting);
  const seen = new Set(direct.map((item) => item.kind + ':' + item.id));
  const titles = credits.all
    .filter((item) =>
      directing ? item.jobs.some((job) => job.job.toLowerCase() === 'director') : !hasCast || item.acting,
    )
    .filter((item) => !seen.has(item.kind + ':' + item.id))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 4)
    .map((item) => {
      const overview = person.knownForOverviews?.[item.kind + ':' + item.id];
      return film({ ...item, overview, tmdbVoteAverage: item.rating }, item.kind);
    });
  return { heading: directing ? 'Directed by ' + person.name.split(/\s+/).at(-1) : 'Known for', titles };
}
