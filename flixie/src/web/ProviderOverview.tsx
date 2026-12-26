import {useBrowseCountry, type ViewingCountry} from './browseCountry';
import MobileFilmViewing from './MobileFilmViewing';
import { Loading } from "./Loading";
import CinemaStatus from "./CinemaStatus";
import { UkViewingNote } from './UkViewingNote';
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useSession } from "./auth";
import { useLoad } from "./hooks";
import { imageUrl, type Film } from "./models";
import { matchesSavedProvider, noHomeOffers, offerLabel, providerOffers, type ProviderOffer } from "./watchProviders";
import "./provider-overview.css";

function ProviderLogo({ offer }: { offer: ProviderOffer }) {
  const [failed, setFailed] = useState(false);
  const src = imageUrl(offer.logo, "w92");
  return src && !failed ? <img src={src} width={44} height={44} alt="" onError={() => setFailed(true)} /> :
    <span className="fx-provider-initial" aria-hidden="true">{offer.name.slice(0, 1)}</span>;
}

export function ProviderOverview({ film, onOptions, onSignIn, compact = false }: {
  film: Film;
  onOptions: (viewing?: ViewingCountry) => void;
  onSignIn: () => void;
  compact?: boolean;
}) {
  const { api, user, identity } = useSession();
  const {country,ready,chooseCountry}=useBrowseCountry();
  const countryName = new Intl.DisplayNames(["en-GB"], { type: "region" }).of(country) ?? country;
  const availability = useLoad(`overview-offers:${film.kind}:${film.id}:${country}:${ready}`, signal =>
    ready?api.options(film, country, signal).then(raw => providerOffers(raw, film)):Promise.resolve([]));
  const services = useLoad(`overview-services:${identity?.uid ?? "guest"}:${user?.id ?? "none"}`, signal =>
    user ? api.savedProviders(user.id, signal) : Promise.resolve(null));
  const offers = availability.data ?? [];
  const matches = user && services.data ? offers.filter(offer => matchesSavedProvider(offer, services.data)) : [];
  const visible = (matches.length ? matches : offers).slice(0, 3);
  const loading = !ready || availability.loading || Boolean(offers.length && user && services.loading);
  const hasPaidOnly = visible.some(offer => !offer.kinds.includes("stream"));
  if (compact && film.kind === 'movie') {
    return <MobileFilmViewing film={film} country={country} countryName={countryName} ready={ready}
      chooseCountry={chooseCountry} onOptions={() => onOptions({country,chooseCountry})}
      offers={matches.length ? matches : offers} matched={matches.length > 0}
      loading={loading} error={availability.error} retry={availability.retry}
      serviceError={services.error} retryServices={services.retry}
      savedServices={services.data?.length} />;
  }
  return <section className="fx-provider-overview" aria-label="Where to watch" aria-busy={loading}>
    <div className="fx-provider-overview-heading">
      <div><h3>{matches.length ? "On your services" : "Where to watch"}</h3><span>{countryName}</span></div>
      <button className="fx-text-button" type="button" onClick={() => onOptions()}>All options<ArrowUpRight size={14} aria-hidden="true" /></button>
    </div>
    {ready && film.kind === "movie" && <CinemaStatus id={film.id} region={country} countryName={countryName}/>}
    <UkViewingNote film={film} country={country}/>
    {availability.error ? <div className="fx-provider-overview-message" role="alert"><p>{availability.error}</p><button className="fx-text-button" onClick={availability.retry}>Try again</button></div> :
      loading ? <Loading layout="providers" label="Checking your viewing options…"/> : <>
        {offers.length > 0 && user && services.error && <div className="fx-provider-overview-message" role="alert"><p>Your services couldn’t be checked. These are the listed viewing options.</p><button className="fx-text-button" onClick={services.retry}>Retry your services</button></div>}
        {offers.length > 0 && user && services.data && !services.error && !matches.length && <p className="fx-provider-overview-note">{services.data.length ? "No matches for your saved services." : "Add your services in the Flixie app to highlight your matches."}</p>}
        {visible.length ? <ul className="fx-overview-provider-list">
          {visible.map(offer => {
            const contents = <><ProviderLogo offer={offer} /><span className="fx-overview-provider-copy"><strong>{offer.name}</strong><small>{offerLabel(offer)}</small></span></>;
            return <li key={offer.id}>{offer.href ? <a className="fx-overview-provider" href={offer.href} target="_blank" rel="noopener noreferrer" aria-label={`${offer.name}, ${offerLabel(offer)} — viewing details on TMDB`}>{contents}<ArrowUpRight className="fx-overview-provider-arrow" size={16} aria-hidden="true" /></a> : <div className="fx-overview-provider">{contents}</div>}</li>;
          })}
        </ul> : <p className="fx-provider-overview-note">{noHomeOffers}</p>}
        {offers.length > 0 && !user && <button className="fx-text-button" type="button" onClick={onSignIn}>Sign in to highlight your services</button>}
        {visible.length > 0 && <p className="fx-provider-overview-source">TMDB / JustWatch{hasPaidOnly ? " · Rentals and purchases cost extra." : ""}</p>}
      </>}
  </section>;
}
