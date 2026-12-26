import {useState} from 'react';
import {Check, ChevronDown, ChevronRight, Globe2, MonitorX, Ticket} from 'lucide-react';
import {websiteAnalytics} from '../websiteAnalytics';
import {useSession} from './auth';
import type {ViewingCountry} from './browseCountry';
import {currentCinemaStatus} from './cinemaEvidence';
import {Sheet} from './components';
import {useLoad} from './hooks';
import {Loading} from './Loading';
import {imageUrl, type Film} from './models';
import {discoveryCountries} from './publicDiscovery';
import {UkViewingNote} from './UkViewingNote';
import {offerLabel, type ProviderOffer} from './watchProviders';

function FilmCountry({country, countryName, chooseCountry}: ViewingCountry & {countryName:string}) {
  const {user} = useSession();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const choices = discoveryCountries.filter(([code,name]) =>
    name.toLowerCase().includes(term) || code.toLowerCase() === term);
  const close = () => { setOpen(false); setQuery(''); };
  return <>
    <button type="button" className="fx-film-country" aria-haspopup="dialog"
      aria-label={`Viewing country, ${countryName}`} onClick={() => setOpen(true)}>
      <Globe2 size={17} aria-hidden="true"/>{countryName}<ChevronDown size={15} aria-hidden="true"/>
    </button>
    {open && <Sheet title="Where are you watching?" className="fx-film-countries" onClose={close}>
      <p>{user ? 'This changes the listings on this page. Your profile stays the same.' :
        'We’ll show viewing options for this country. You can change it again at signup.'}</p>
      <input type="search" aria-label="Search countries" placeholder="Search countries" value={query}
        onChange={e => setQuery(e.target.value)}/>
      <div className="fx-country-list">
        {choices.length ? choices.map(([code,name]) =>
          <button type="button" key={code} aria-pressed={code === country}
            onClick={() => {
              if (code !== country) websiteAnalytics().capture('website_viewing_country_changed', {is_authenticated:Boolean(user)});
              chooseCountry(code);
              close();
            }}>
            {name}{code === country && <Check size={19} aria-hidden="true"/>}
          </button>) : <p role="status">No country found. Try another name.</p>}
      </div>
    </Sheet>}
  </>;
}

function OfferRow({label, offers, onOptions}: {label:string; offers:ProviderOffer[]; onOptions:()=>void}) {
  if (!offers.length) return null;
  const sample = offers.slice(0, 2);
  return <button type="button" className="fx-film-offer" onClick={onOptions} aria-haspopup="dialog">
    <span><strong>{label}</strong><small>{sample.map(offer => offer.name).join(' · ')}
      {offers.length > sample.length && ` +${offers.length - sample.length}`}</small></span>
    {sample.map(offer => {
      const src = imageUrl(offer.logo, 'w92');
      return src && <img key={offer.id} src={src} alt="" width={36} height={36} onError={e => {e.currentTarget.hidden=true;}}/>;
    })}
    <ChevronRight size={18} aria-hidden="true"/>
  </button>;
}

type Props = ViewingCountry & {
  film:Film; countryName:string; ready:boolean; onOptions:()=>void;
  offers:ProviderOffer[]; matched:boolean; savedServices?:number;
  loading:boolean; error:string; retry:()=>void; serviceError:string; retryServices:()=>void;
};

export default function MobileFilmViewing({film, country, countryName, ready, chooseCountry, onOptions,
  offers, matched, savedServices, loading, error, retry, serviceError, retryServices}:Props) {
  const {api} = useSession();
  const cinema = useLoad(`cinema:${film.id}:${country}:${ready}`, signal =>
    ready ? api.cinemaStatus(film.id,country,signal) : Promise.resolve(null));
  const inCinemas = currentCinemaStatus(cinema.data,country);
  const waiting = loading || (!offers.length && cinema.loading);
  // Keep the overview compact. All options lists every service and price type.
  const rows = ['Stream', 'Rent or buy', 'Rent', 'Buy'].map(label =>
    ({label, items:offers.filter(offer => offerLabel(offer) === label)}));
  const paid = offers.some(offer => !offer.kinds.includes('stream'));
  return <section className="fx-provider-overview fx-film-viewing" aria-label="Where to watch" aria-busy={waiting}>
    <div className="fx-provider-overview-heading">
      <h2>Where to watch</h2>
      {ready && <FilmCountry country={country} countryName={countryName} chooseCountry={chooseCountry}/>}
    </div>
    <UkViewingNote film={film} country={country}/>
    {offers.length > 0 && (serviceError ? <p role="alert">Your services couldn’t be checked.{' '}
      <button type="button" className="fx-text-button" onClick={retryServices}>Retry your services</button></p> :
      matched ? <p>On your services</p> : savedServices ? <p>No matches for your saved services.</p> : null)}
    {error ? <p role="alert">{error} <button type="button" className="fx-text-button" onClick={retry}>Try again</button></p> :
      waiting ? <Loading layout="providers" label="Checking viewing options…"/> : null}
    <div className="fx-film-offers">
      {inCinemas && <button type="button" className="fx-film-offer" onClick={onOptions} aria-haspopup="dialog">
        <Ticket className="fx-film-ticket" size={24} aria-hidden="true"/>
        <span><strong>In cinemas</strong><small>{offers.length || error || waiting ? 'Check local showtimes.' :
          'No streaming, rental or purchase options listed.'}</small></span>
        <ChevronRight size={18} aria-hidden="true"/>
      </button>}
      {!error && !waiting && (offers.length ? rows.map(row =>
        <OfferRow key={row.label} label={row.label} offers={row.items} onOptions={onOptions}/>) :
        !inCinemas && <div className="fx-film-offer">
          <MonitorX size={22} aria-hidden="true"/>
          <span><strong>{cinema.error ? 'No home viewing options listed' : 'No listings yet'}</strong>
            <small>Try another country or save the film for later.</small></span>
        </div>)}
    </div>
    {cinema.error && <p>Couldn’t check cinemas. <button type="button" className="fx-text-button" onClick={cinema.retry}>Retry cinemas</button></p>}
    <div className="fx-film-source">
      <small>TMDB / JustWatch{paid && ' · Rentals and purchases cost extra.'}</small>
      <button type="button" className="fx-text-button" onClick={onOptions} disabled={!ready}>All options<ChevronRight size={16} aria-hidden="true"/></button>
    </div>
  </section>;
}
