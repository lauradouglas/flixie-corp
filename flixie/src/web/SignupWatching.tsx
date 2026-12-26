import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { FlixieApi } from './api';
import { guestCountryPreference } from './browseCountry';
import { useLoad } from './hooks';
import { maxSavedProviders } from './watchProviders';

function browserRegion() {
  // A language alone doesn't tell us which country's catalogue to use.
  try {
    return new Intl.Locale(window.navigator.language).region;
  } catch {
    return undefined;
  }
}

export function useSignupWatching(api: FlixieApi, joining: boolean, busy: boolean) {
  // Keep production signup compatible until the regional catalogue API is live.
  const enabled = joining && (!import.meta.env?.PROD || import.meta.env.VITE_REGIONAL_SIGNUP === 'true');
  const panel = useId();
  // A form choice (including opting out) wins over a guest preference or locale.
  const [choice, setChoice] = useState<number | null>();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const countries = useLoad(`signup-countries:${enabled}`, signal =>
    enabled ? api.signupCountries(signal) : Promise.resolve([]));
  const [preferred] = useState(guestCountryPreference);
  const [locale] = useState(browserRegion);
  const country = choice === undefined
    ? countries.data?.find(c => c.region === preferred) ?? countries.data?.find(c => c.region === locale)
    : countries.data?.find(c => c.id === choice);
  // Leave the optional catalogue unloaded until requested. Keep it available
  // after closing if needed to validate selections when the country changes.
  const lookup = open || selected.length > 0 ? country : undefined;
  const services = useLoad(`signup-services:${lookup?.id}`, signal =>
    lookup ? api.streamingProviders(lookup, signal) : Promise.resolve([]));
  const providers = services.data ?? [];
  const ids = providers.filter(p => selected.includes(p.id)).map(p => p.id);
  const atLimit = ids.length >= maxSavedProviders;
  const search = query.trim().toLowerCase();
  const visible = providers.filter((provider, index) => search
    ? provider.name.toLowerCase().includes(search)
    : all || index < 5 || ids.includes(provider.id));

  function changeCountry(id?: number | null) {
    setChoice(id);
    setQuery('');
    setAll(false);
    if (!id) {
      setSelected([]);
      setOpen(false);
    } else if (selected.length) {
      // Show which previously chosen services still apply to the new country.
      setOpen(true);
      if (services.data) setSelected(ids);
    }
  }

  return {
    reset: () => changeCountry(),
    // Derive the payload from the current response even while switching
    // countries. A slow or unavailable catalogue never blocks registration.
    fields: country ? { countryId: country.id, ...(ids.length ? { watchProviderIds: ids } : {}) } : {},
    controls: enabled && <div className="fx-signup-watching">
      <label>Which country do you watch in?
        <select value={country?.id ?? ''} disabled={busy || !countries.data}
          onChange={event => changeCountry(Number(event.target.value) || null)}>
          <option value="">{countries.loading ? 'Loading countries…' : 'Select country (optional)'}</option>
          {countries.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {countries.error
        ? <p className="fx-small fx-muted" role="status">You can sign up without a country.{' '}
          <button className="fx-text-button" type="button" disabled={busy} onClick={countries.retry}>Retry countries</button></p>
        : <p className="fx-small fx-muted">We’ll show you where to stream, rent or buy in this country.</p>}
      {country && <>
        <button type="button" className="fx-text-button fx-signup-toggle" disabled={busy}
          aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
          {ids.length ? `Streaming services (${ids.length} selected)` : 'Choose streaming services (optional)'}
          <ChevronDown size={18} aria-hidden="true"/>
        </button>
        <div id={panel} hidden={!open}>
          {services.loading ? <p role="status">Loading services for {country.name}…</p>
            : services.error ? <p role="status">We couldn’t load services for {country.name}. You can still sign up.{' '}
              <button type="button" className="fx-text-button" disabled={busy} onClick={services.retry}>Try again</button></p>
            : !providers.length ? <p role="status">We don’t have streaming listings for {country.name} yet.</p>
            : <>
              <input type="search" aria-label="Search streaming services" placeholder="Search streaming services"
                value={query} disabled={busy} onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}/>
              {atLimit && <p role="status">Remove a service to choose another. You can save up to {maxSavedProviders}.</p>}
              <div className="fx-signup-services" role="group" aria-label={`Streaming services in ${country.name}`}>
                {visible.map(p => <label key={p.id} className="fx-check">
                  <input type="checkbox" disabled={busy || (atLimit && !ids.includes(p.id))}
                    checked={ids.includes(p.id)} onChange={e =>
                      setSelected(e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id))}/>
                  {/^\/[\w.-]+$/.test(p.logo) && <img src={`https://image.tmdb.org/t/p/w92${p.logo}`}
                    loading="lazy" width={30} height={30} alt="" onError={e => { e.currentTarget.hidden = true; }}/>}
                  {p.name}
                </label>)}
                {!visible.length && <p role="status">No matching services in {country.name}.</p>}
              </div>
              {!search && !all && visible.length < providers.length &&
                <button className="fx-text-button" type="button" disabled={busy} onClick={() => setAll(true)}>Show all services</button>}
              <p className="fx-small fx-muted">Availability by JustWatch via TMDB</p>
            </>}
        </div>
      </>}
    </div>,
  };
}
