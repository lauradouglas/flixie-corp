import {
  seasonWithProgress, validEpisodeDate,
  type SeasonProgressChange, type ShowEpisode, type ShowSeason,
} from './showSeasons';

export const maxCatchUpEpisodes = 10000;
type Catalogue = { ordered: ShowEpisode[]; stop: 'gap' | 'unloaded' | 'end' };

// The index and inline season lists arrive in broadcast order. A missing
// season, date or episode ends the safe range, even if later entries exist.
export function episodeCatalogue(seasons: ShowSeason[], details: Map<number, ShowEpisode[]>, now = new Date()): Catalogue {
  const ordered: ShowEpisode[] = [];
  const seen = new Set<number>();
  const today = now.toISOString().slice(0, 10);
  let expectedSeason = 1;
  for (const season of seasons) {
    if (season.number === 0) continue;
    if (season.number !== expectedSeason) return {ordered, stop: 'gap'};
    expectedSeason++;
    const loaded = details.get(season.number);
    if (season.episodeCount !== undefined && !loaded) return {ordered, stop: 'unloaded'};
    const episodes = loaded ? seasonWithProgress(season, loaded) : season.episodes;
    const count = season.catalogueEpisodeCount;
    if (!episodes.length || (count !== undefined && count !== episodes.length) ||
        (season.episodeCount !== undefined && season.episodeCount !== episodes.length)) {
      return {ordered, stop: 'gap'};
    }
    let previous = 0;
    for (const episode of episodes) {
      // Combined broadcasts can skip a number only in a verified full season.
      if (episode.season !== season.number || seen.has(episode.id) || episode.number <= previous ||
          ((!previous || count === undefined) && episode.number !== previous + 1) ||
          !validEpisodeDate(episode.date)) return {ordered, stop: 'gap'};
      if (episode.date > today) return {ordered, stop: 'end'};
      previous = episode.number;
      seen.add(episode.id);
      ordered.push(episode);
    }
  }
  return {ordered, stop: 'end'};
}

// Only the explicit preview needs earlier seasons. Retain successful reads
// for the lifetime of the picker so a retry only requests missing details.
export async function prepareCatchUp(
  seasons: ShowSeason[], target: number, details: Map<number, ShowEpisode[]>,
  load: (season: ShowSeason) => Promise<ShowEpisode[]>, signal: AbortSignal,
) {
  const pending = seasons.filter(s => s.number > 0 && s.number <= target &&
    s.episodeCount !== undefined && !details.has(s.number));
  let failed = false;
  async function worker() {
    while (!signal.aborted && !failed) {
      const season = pending.shift();
      if (!season) return;
      try {
        const episodes = season.episodeCount ? await load(season) : [];
        if (!signal.aborted) details.set(season.number, episodes);
      } catch {
        failed = true;
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(3, pending.length)}, worker));
  if (failed) throw new Error('We couldn’t check every season. Your progress hasn’t changed.');
  return episodeCatalogue(seasons, details);
}

export function previewThrough({ordered, stop}: Catalogue, id: number) {
  const index = ordered.findIndex(e => e.id === id);
  if (index < 0) return;
  const {season, number} = ordered[index];
  const episodes: SeasonProgressChange['episodes'] = ordered.slice(0, index + 1)
    .filter(e => !e.watched)
    .map(e => ({id: e.id, number: e.number, season: e.season, previous: null}));
  const earlier = season === 2 ? 'Season 1' : `Seasons 1–${season - 1}`;
  const part = number === 1 ? 'episode 1' : `episodes 1–${number}`;
  const next = ordered.slice(index + 1).find(e => !e.watched);
  return {
    change: {through: {id, season, number}, episodes},
    description: season === 1 ? `Season 1, ${part}` : `${earlier} and ${part} of season ${season}`,
    existing: index + 1 - episodes.length,
    following: next ? `Up next · S${next.season} E${next.number}` : stop === 'end' ? 'All released episodes watched' : '',
  };
}
