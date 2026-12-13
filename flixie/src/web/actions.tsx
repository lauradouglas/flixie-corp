import { Loading } from "./Loading";
import CinemaStatus from "./CinemaStatus";
import { noHomeOffers, providerGroups } from "./watchProviders";
import {useBrowseCountry} from './browseCountry';
import {discoveryCountries} from './publicDiscovery';
import { useState, type FormEvent } from "react";
import { ArrowRight, Monitor } from "lucide-react";
import { useSession } from "./auth";
import { ErrorState, Sheet } from "./components";
import { useLoad, errorMessage } from "./hooks";
import {
  imageUrl,
  list,
  object,
  text,
  type Film,
  type Plan,
} from "./models";
export type Action =
  | { type: "login"; save?: Film }
  | { type: "log"; film: Film }
  | { type: 'rate-show'; film: Film; onSaved?: () => void }
  | { type: "options"; film: Film }
  | { type: "picker"; mood?:'laugh'|'hooked' }
  | { type: "plan"; plan: Plan }
  | { type: "terms"; version: string };
export { WatchLog } from "./WatchLog";
export function WatchOptions({
  film,
  onClose,
}: {
  film: Film;
  onClose: () => void;
}) {
  const { api } = useSession();
  const {country:resolvedCountry,ready}=useBrowseCountry();
  const [override,setCountry]=useState<string|null>(null);
  const country=override??resolvedCountry;
  const countryReady=override!==null||ready;
  const result = useLoad(
    `options:${film.kind}:${film.id}:${country}:${countryReady}`,
    (signal) => countryReady ? api.options(film, country, signal).then(providerGroups) : Promise.resolve(null),
  );
  const groups = result.data ?? {};
  return (
    <Sheet title="Watch options" onClose={onClose}>
      <h3>{film.title}</h3>
      <label htmlFor="fx-country">Country</label>
      <select
        id="fx-country"
        value={country}
        onChange={(e) => setCountry(e.target.value)}
      >
        {discoveryCountries.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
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
          {[
            ["stream", "Subscription / free"],
            ["rent", "Rent"],
            ["buy", "Buy"],
          ].map(
            ([key, label]) =>
              list(groups[key]).length > 0 && (
                <section key={key} className="fx-provider-group">
                  <h3>{label}</h3>
                  {list(groups[key]).map((value, i) => {
                    const row = object(value),
                      link = text(row.watchUrl);
                    let href: string | undefined;
                    try {
                      const url = new URL(link);
                      if (url.protocol === "https:") href = url.href;
                    } catch {}
                    return (
                      <div className="fx-option" key={text(row.id) || i}>
                        {imageUrl(text(row.logoPath), "w92") && (
                          <img
                            src={imageUrl(text(row.logoPath), "w92")}
                            alt=""
                          />
                        )}
                        <div>
                          <strong>
                            {text(row.providerName, "Viewing option")}
                          </strong>
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Check viewing details <ArrowRight size={14} />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </section>
              ),
          )}
          {!["stream", "rent", "buy"].some((k) => list(groups[k]).length) && (
            <p>{noHomeOffers}</p>
          )}
          <p className="fx-small fx-muted">
            Availability is supplied through TMDB / JustWatch. Subscriptions,
            rentals or purchases may be required.
          </p>
        </>
      )}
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
