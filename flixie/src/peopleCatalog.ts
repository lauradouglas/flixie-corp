import { personData as snapshot } from "./catalogData";
import type { Talent, TalentCredits } from "./web/personDetails";
export interface PersonSnapshot { person: Talent; credits: TalentCredits }
export const catalogPeople = snapshot.people as PersonSnapshot[];
export type LinkedPerson = Pick<Talent, 'id' | 'name'>;
export type LinkedCredits = {directors: LinkedPerson[]; cast: LinkedPerson[]};

// Only link published profiles with a matching film and an explicit role.
// A guest appearance in one episode is not a series-wide cast credit.
export function publishedFilmCredits(title: {id: number; kind: string}): LinkedCredits | undefined {
  if (title.kind !== 'movie') return;
  const directors: LinkedPerson[] = [], cast: LinkedPerson[] = [];
  for (const {person, credits} of catalogPeople) {
    const credit = credits.all.find(row => row.kind === title.kind && row.id === title.id);
    if (!credit) continue;
    const link = {id: person.id, name: person.name};
    if (credit.jobs.some(job => job.job === 'Director')) directors.push(link);
    if (credit.acting) cast.push(link);
  }
  if (directors.length || cast.length) return {directors, cast};
}
export const peopleCatalogDate = snapshot.updatedAt;
export const personCatalogKey = (id: number) => `person-${id}`;
export const catalogPerson = (value: string | number) => catalogPeople.find(p =>
  typeof value === "number" ? p.person.id === value : personCatalogKey(p.person.id) === value);
export const personPages = Object.fromEntries(catalogPeople.map(({ person }) => [personCatalogKey(person.id), {
  path: `/people/${person.id}`, title: `${person.name}: Biography, Films & TV Credits | Flixie`,
  description: `Explore ${person.name}'s biography, photos and film and TV credits on Flixie. ${person.biography}`.slice(0,157).trim(), label: person.name,
}])) as Record<`person-${number}`, { path: string; title: string; description: string; label: string }>;
