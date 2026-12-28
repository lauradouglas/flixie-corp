import {useSession} from './auth';
import {useBrowseCountry} from './browseCountry';
import {currentCinemaStatus} from './cinemaEvidence';
import {useLoad} from './hooks';
import type {Film} from './models';
import {providerOffers} from './watchProviders';

// The panel and page description share one country and one set of public
// requests. Personal service matches are for the panel only.
export function useTitleViewing(film?: Film) {
  const {api} = useSession();
  const viewing = useBrowseCountry();
  const {country, ready} = viewing;
  const key = `${film?.kind}:${film?.id}:${country}:${ready}`;
  const availability = useLoad('overview-offers:' + key, async signal =>
    ready && film ? providerOffers(await api.options(film, country, signal), film) : undefined);
  const cinema = useLoad('cinema:' + key, signal =>
    ready && film?.kind === 'movie' ? api.cinemaStatus(film.id, country, signal) : Promise.resolve(null));
  const listing = currentCinemaStatus(cinema.data, country);
  return {...viewing, availability, cinema, listing, offers: availability.data, inCinemas: !!listing};
}

export type TitleViewing = ReturnType<typeof useTitleViewing>;
