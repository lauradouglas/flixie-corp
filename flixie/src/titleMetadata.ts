import { ukViewingGuide } from './editorial/ukViewing';
import type { ProviderOffer } from './web/watchProviders';
import type { Film } from './web/models';

/** Shared by prerendering and client navigation so hydration preserves search metadata. */
export function titleMetadata(
  title: Pick<Film, 'id' | 'kind' | 'title' | 'releaseDate'>,
  live?: {country: string; offers?: ProviderOffer[]; inCinemas: boolean},
) {
  const guide = ukViewingGuide(title);
  const year = /^\d{4}(?:-|$)/.test(title.releaseDate) ? title.releaseDate.slice(0, 4) : '';
  const name = `${title.title}${year ? ` (${year})` : ''}`;
  if (title.kind === 'movie') {
    const pageTitle = guide?.searchTitle ?? `${name} | Flixie`;
    if (guide && (!live || live.country === 'GB')) return { title: pageTitle, description: guide.description };
    const description = live && regionalDescription(name, live.country, live.offers, live.inCinemas);
    return {
      title: pageTitle,
      description: description ?? `Check whether ${name} is in cinemas and see where to stream, rent or buy it in your country. Save it to your Flixie watchlist.`,
    };
  }
  return {
    title: `${name}: Watchlist & Where to Watch | Flixie`,
    description: `Find where to watch ${name}, explore its cast and read public reviews. Save it to your Flixie watchlist.`,
  };
}

// Only public offers for this country may appear in metadata. Saved services
// and the visitor's watchlist never influence the description.
function regionalDescription(name: string, country: string, offers: ProviderOffer[] | undefined, inCinemas: boolean) {
  if (country !== 'GB' && country !== 'US') return;
  const facts: string[] = [];
  if (inCinemas) facts.push(country === 'GB' ? 'In cinemas.' : 'In theaters.');
  if (offers?.length) {
    const names = (kind: ProviderOffer['kinds'][number]) =>
      offers.filter(offer => offer.kinds.includes(kind)).slice(0, 2).map(offer => offer.name).join(' or ');
    const stream = names('stream'), rent = names('rent'), buy = names('buy');
    if (stream) facts.push(`Stream on ${stream}.`);
    if (rent && rent === buy) facts.push(`Rent or buy on ${rent}.`);
    else {
      if (rent) facts.push(`Rent on ${rent}.`);
      if (buy) facts.push(`Buy on ${buy}.`);
    }
  }
  const region = country === 'GB' ? 'UK' : 'US';
  const detail = facts.length ? facts.join(' ') : 'Check local cinema, streaming, rental and purchase options.';
  return `Where to watch ${name} in the ${region}. ${detail}`;
}
