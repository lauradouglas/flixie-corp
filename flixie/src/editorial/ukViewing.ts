import type { Film } from '../web/models';

const infinityCastle = {
  searchTitle: 'Demon Slayer: Infinity Castle (2025) – Where to Watch in the UK | Flixie',
  description: 'Demon Slayer: Infinity Castle is streaming on Crunchyroll in the UK. Watch the first film in Japanese with English subtitles or with the English dub.',
  watchUrl: 'https://www.crunchyroll.com/series/G8DHV7809/demon-slayer-kimetsu-no-yaiba-infinity-castle',
  linkLabel: 'Watch Infinity Castle I on Crunchyroll',
  // Release territory and audio confirmed by https://demonslayer-anime.com/hta/news/?id=70816
  note: 'The first Infinity Castle film joined Crunchyroll in the UK on 28 July 2026. Choose Japanese audio with English subtitles or the English dub.',
};

export function ukViewingGuide(title: Pick<Film, 'id' | 'kind'>) {
  return title.kind === 'movie' && title.id === 1311031 ? infinityCastle : undefined;
}
