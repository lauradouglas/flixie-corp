import { Loading } from "./Loading";
import {websiteAnalytics} from '../websiteAnalytics';
import CinemaStatus from "./CinemaStatus";
import { noHomeOffers, providerOffers, type ProviderOffer } from "./watchProviders";
import './watch-options.css';
import {useBrowseCountry, type ViewingCountry} from './browseCountry';
import {discoveryCountries} from './publicDiscovery';
import { useState, type FormEvent } from "react";
import { ArrowUpRight, Globe2, Monitor } from "lucide-react";
import { useSession } from "./auth";
import { ErrorState, Poster, Sheet } from "./components";
import { useLoad, errorMessage } from "./hooks";
import {
  imageUrl,
  type Film,
  type Plan,
} from "./models";
export type Action =
  | { type: "login"; save?: Film; log?: Film }
  | { type: "choose-watch" }
  | { type: "log"; film: Film; onSaved?:()=>void }
  | { type: 'rate-show'; film: Film; onSaved?: () => void }
  | { type: "options"; film: Film; viewing?: ViewingCountry }
  | { type: "picker"; planStart?:boolean; together?:boolean; friendId?: string; mood?:'laugh'|'hooked' }
  | { type: "plan-film"; film?: Film; mode?: "one"|"poll"|"later"; repeat?:string[] }
  | { type: "plan"; plan: Plan }
  | { type: "terms"; version: string };
export { WatchLog } from "./WatchLog";
function OptionLogo({offer}:{offer:ProviderOffer}) {
  const src=imageUrl(offer.logo,"w92");
  const [failed,setFailed]=useState('');
  return src&&failed!==src ? <img src={src} alt="" width={40} height={40} onError={()=>setFailed(src)}/>
    : <span className="fx-options-initial" aria-hidden="true">{offer.name.slice(0,1)}</span>;
}
export function WatchOptions({
  film,
  onClose,
  viewing,
}: {
  film: Film;
  onClose: () => void;
  viewing?: ViewingCountry;
}) {
  const { api, user } = useSession();
  const {country:resolvedCountry,ready}=useBrowseCountry();
  const [override,setCountry]=useState<string|null>(viewing?.country ?? null);
  const country=override??resolvedCountry;
  const countryReady=override!==null||ready;
  const result = useLoad(
    `options:${film.kind}:${film.id}:${country}:${countryReady}`,
    (signal) => countryReady ? api.options(film, country, signal).then(value => providerOffers(value, film)) : Promise.resolve(null),
  );
  const offers = result.data ?? [];
  function closeOptions() {
    // Compare countries inside the dialog without refetching the page for
    // every choice. Carry the final selection back to the film on close.
    if (viewing && country !== viewing.country) viewing.chooseCountry(country);
    onClose();
  }
  return (
    <Sheet title="Watch options" description={film.title} headerArtwork={<Poster film={film} className="fx-options-poster"/>}
      presentation="modal" className="fx-options-modal" onClose={closeOptions}>
      <div className="fx-options-body">
      <div className="fx-options-country">
      <label htmlFor="fx-country"><Globe2 size={18} aria-hidden="true"/>Country</label>
      <select
        id="fx-country"
        value={country}
        onChange={e => {
          if (viewing && country !== e.target.value)
            websiteAnalytics().capture('website_viewing_country_changed', {is_authenticated:Boolean(user)});
          setCountry(e.target.value);
        }}
      >
        {discoveryCountries.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      </div>
      {countryReady && film.kind === "movie" && (
        <CinemaStatus id={film.id} region={country}
          countryName={discoveryCountries.find(([id]) => id === country)?.[1] ?? country} />
      )}
      {!countryReady||result.loading ? (
        <Loading layout="providers" label="Checking viewing options…"/>
      ) : result.error ? (
        <ErrorState message={result.error} retry={result.retry} />
      ) : (
        <>
          <div className="fx-options-groups">{([
            ["stream", "Subscription / free"],
            ["rent", "Rent"],
            ["buy", "Buy"],
          ] as const).map(
            ([key, label]) =>
              offers.some(offer => offer.kinds.includes(key)) && (
                <section key={key} className="fx-options-group" aria-label={label}>
                  <h3>{label}<span>{offers.filter(offer => offer.kinds.includes(key)).length}</span></h3>
                  <ul className="fx-options-list">{offers.filter(offer => offer.kinds.includes(key)).map(offer => {
                    const content=<>
                      <OptionLogo offer={offer}/>
                      <strong>{offer.name}</strong>
                      {offer.href && <ArrowUpRight size={18} aria-hidden="true"/>}
                    </>;
                    return (
                      <li key={offer.id}>{offer.href ? <a className="fx-options-provider" href={offer.href} target="_blank" rel="noopener noreferrer"
                        aria-label={`Check viewing details for ${offer.name} · ${label}`}>{content}</a> : <div className="fx-options-provider">{content}</div>}</li>
                    );
                  })}</ul>
                </section>
              ),
          )}</div>
          {!offers.length && (
            <p>{noHomeOffers}</p>
          )}
          <p className="fx-options-source fx-small fx-muted">
            Availability is supplied through TMDB / JustWatch. Subscriptions,
            rentals or purchases may be required.
          </p>
        </>
      )}
      </div>
    </Sheet>
  );
}
export { default as Picker } from './PickForUsDialog';

export function TermsSheet({
  version,
  onClose,
  onAccepted,
}: {
  version: string;
  onClose: () => void;
  onAccepted: () => void;
}) {
  const { api } = useSession();
  const [accepted, setAccepted] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accepted || busy || !version) return;
    setBusy(true);
    try {
      await api.acceptTerms(version);
      onAccepted();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Flixie’s terms" onClose={onClose}>
      <form onSubmit={submit}>
        <p>
          Read the{" "}
          <a
            className="fx-underlined"
            href="/web/terms.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            Terms of Use
          </a>{" "}
          and{" "}
          <a
            className="fx-underlined"
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Privacy Policy
          </a>{" "}
          before continuing.
        </p>
        <label className="fx-check">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          I accept Flixie’s Terms of Use and Privacy Policy.
        </label>
        {error && <ErrorState message={error} />}
        <div className="fx-button-row">
          <button
            className="fx-button fx-primary"
            disabled={!accepted || busy || !version}
          >
            {busy ? "Saving…" : "Accept and continue"}
          </button>
          <button type="button" className="fx-button" onClick={onClose}>
            Later
          </button>
        </div>
      </form>
    </Sheet>
  );
}
