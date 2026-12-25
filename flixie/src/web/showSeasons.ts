import { list, number, object, text } from './models';
export interface ShowEpisode { id: number; season: number; number: number; name: string; overview: string; still: string; date: string; runtime: number | null; watched: boolean }
export interface ShowSeason { id: number; number: number; name: string; episodes: ShowEpisode[];
  episodeCount?: number; watchedIds?: number[];
  supportsCatchUp?: boolean; catalogueEpisodeCount?: number;
}
export interface EpisodeSpoilerChoice { viewer: string | null; show: boolean }
/** Episode details start visible; an explicit hide choice stays with its viewer. */
export function showEpisodeSpoilers(viewer: string | null, choice?: EpisodeSpoilerChoice): boolean {
  return choice?.viewer === viewer ? choice.show : true;
}
export function showSeasons(value: unknown, showId: number): ShowSeason[] {
  const raw = object(value);
  if (raw.id !== showId || raw.episodeMetadataUnavailable || !Array.isArray(raw.seasons)) throw new Error('Episode details could not be loaded. Please try again.');
  const seen = new Set<number>(), episodes = new Set<number>();
  const supportsCatchUp = object(raw.episodeProgressCapabilities).catchUp === true;
  return raw.seasons.map(value => {
    const s = object(value), id = number(s.id), n = number(s.seasonNumber);
    if (!id || id<1 || !Number.isSafeInteger(id) || n === null || !Number.isSafeInteger(n) || n < 0 || seen.has(n) || (s.showId !== undefined && s.showId !== showId)) throw new Error('Season details could not be loaded. Please try again.');
    seen.add(n);
    const name = text(s.name, n === 0 ? 'Specials' : `Season ${n}`);
    const catalogueEpisodeCount = number(s.catalogueEpisodeCount) ?? undefined;
    const season = {id, number:n, name, supportsCatchUp, catalogueEpisodeCount};
    if (s.episodesPending === true) {
      const count = number(s.episodeCount);
      if (n < 1 || count == null || !Number.isSafeInteger(count) || count < 0 ||
          (s.progress !== undefined && !Array.isArray(s.progress))) throw new Error('Season details could not be loaded.');
      const watchedIds = list(s.progress).map(row => {
        const {episodeId, watched} = object(row);
        if (typeof episodeId !== 'number' || !Number.isSafeInteger(episodeId) || episodeId < 1 || watched !== true)
          throw new Error('Episode progress could not be loaded.');
        return episodeId;
      });
      return {...season, episodeCount:count, watchedIds, episodes:[]};
    }
    if (!Array.isArray(s.episodes) || (s.episodeCount != null && number(s.episodeCount) !== s.episodes.length))
      throw new Error('Season details could not be loaded. Please try again.');
    return { ...season, episodes:list(s.episodes).map(value => {
      const e=object(value), eid=number(e.id), en=number(e.episodeNumber);
      if (!eid || eid<1 || !Number.isSafeInteger(eid) || en === null || !Number.isSafeInteger(en) || en < 1 || episodes.has(eid) || (e.showId !== undefined && e.showId !== showId) || (e.seasonNumber !== undefined && e.seasonNumber !== n)) throw new Error('Episode details could not be loaded. Please try again.');
      episodes.add(eid);
      const date=text(e.airDate).slice(0,10);
      return { id:eid,season:n,number:en,name:text(e.name,`Episode ${en}`),overview:text(e.overview),still:text(e.stillPath),date:/^\d{4}-\d{2}-\d{2}$/.test(date)?date:'',runtime:number(e.runtime),watched:object(e.userState).watched===true };
    }).sort((a,b)=>a.number-b.number) };
  }).sort((a,b)=>a.number-b.number);
}
export function validEpisodeDate(date: string) {
  return Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}
export function episodeReleased(episode: ShowEpisode, now = new Date()) {
  return validEpisodeDate(episode.date) && episode.date <= now.toISOString().slice(0, 10);
}

export function seasonWithProgress(season: ShowSeason, details: ShowEpisode[]) {
  const watched = new Set(season.watchedIds);
  return details.map(e => ({...e, watched: watched.has(e.id)}));
}

export type SeasonProgressChange = {
  episodes: {id: number; season: number; number: number; previous: null}[];
  through?: Pick<ShowEpisode, 'id' | 'season' | 'number'>;
  revision?: string;
};

export function remainingEpisodes(episodes: ShowEpisode[], season: number): SeasonProgressChange['episodes'] {
  const today = new Date();
  return episodes.filter(e => e.season === season && season > 0 && !e.watched && episodeReleased(e, today))
    .map(({id, number}) => ({id, season, number, previous:null}));
}
