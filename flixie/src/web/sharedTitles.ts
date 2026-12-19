import type { TalentCredit, TalentCredits } from './personDetails';

export interface SharedTitle extends Omit<TalentCredit, 'roles' | 'jobs' | 'acting'> {
  firstRoles: string[];
  secondRoles: string[];
}
const identity = (credit: TalentCredit) => `${credit.kind}:${credit.id}`;
const roles = (credit: TalentCredit) => [...new Set([
  ...(credit.acting ? ['Cast'] : []), ...credit.jobs.map(job => job.job.trim() || 'Crew'),
  ...(!credit.acting && !credit.jobs.length ? ['Crew'] : []),
])];

/** Compare full credits, never the small known-for selection. Film/TV IDs overlap. */
export function sharedTitles(first: TalentCredits, second: TalentCredits): SharedTitle[] {
  const other = new Map(second.all.map(credit => [identity(credit), credit]));
  return first.all.flatMap(credit => {
    const match = other.get(identity(credit));
    return match ? [{ id: credit.id, kind: credit.kind, title: credit.title || match.title,
      posterPath: credit.posterPath || match.posterPath, releaseDate: credit.releaseDate || match.releaseDate,
      popularity: Math.max(credit.popularity, match.popularity), firstRoles: roles(credit), secondRoles: roles(match) }] : [];
  }).sort((a, b) => b.popularity - a.popularity || a.title.toLowerCase().localeCompare(b.title.toLowerCase()) ||
    a.kind.localeCompare(b.kind) || a.id - b.id);
}
