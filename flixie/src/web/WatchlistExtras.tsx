import { watchlistArrivals } from './watchlistArrivals';
import type { Dispatch, SetStateAction } from 'react';
import { useSession } from './auth';
import { ErrorState, Link } from './components';
import { useLoad } from './hooks';
import { list, object, type Film } from './models';
import {
  acceptedSuggestions,
  serviceMatch,
  titleKey,
  watchlistFriends,
  watchlistServices,
} from './watchlistMatches';
import type { WatchlistFilters } from './watchlistSelection';
export function useWatchlistExtras(
  items: Film[],
  filters: WatchlistFilters,
  set: Dispatch<SetStateAction<WatchlistFilters>>,
) {
  const { api, user } = useSession(),
    key = user.id + ':' + items.map(titleKey).join(','),
    hasServices = !!filters.service,
    hasPeople = !!filters.people;
  const services = useLoad(key + user.country + hasServices, (signal) =>
    hasServices ? watchlistServices(api, user, items, signal) : Promise.resolve(null),
  );
  const providers = useLoad(user.id + filters.service, (signal) =>
    filters.service === 'choose' ? api.providerChoices(user.country,signal) : Promise.resolve([]),
  );
  const friends = useLoad(key + hasPeople, (signal) =>
    hasPeople ? watchlistFriends(api, items, signal) : Promise.resolve(null),
  );
  const recommendations = useLoad(key + !!filters.sender, (signal) =>
    filters.sender ? acceptedSuggestions(api, signal) : Promise.resolve(null),
  );
  const available = useLoad(user.id + filters.availableDate, async (signal) => {
    if (!filters.availableDate) return null;
    const r = object(
      await api.request('/availability-alerts/movies?date=' + encodeURIComponent(filters.availableDate), {
        signal,
      }),
    );
    if (r.date !== filters.availableDate || !Array.isArray(r.movieIds))
      throw Error('This availability update could not be loaded.');
    return new Set(list(r.movieIds));
  });
  const arrivals = useLoad('arrivals:' + key + user.country + filters.opportunity, async (signal) =>
    filters.opportunity ? watchlistArrivals(api, user, items, filters.opportunity, signal) : null,
  );
  const enabled = !!(
    filters.opportunity ||
    hasServices ||
    hasPeople ||
    filters.sender ||
    filters.availableDate
  );
  const reads = [
    ...(filters.opportunity ? [arrivals] : []),
    ...(hasServices ? [services] : []),
    ...(hasPeople ? [friends] : []),
    ...(filters.sender ? [recommendations] : []),
    ...(filters.availableDate ? [available] : []),
  ];
  const loading = reads.some((r) => r.loading),
    issue = reads.find((r) => r.error);
  const matches = enabled
    ? items.filter((item) => {
        if (filters.opportunity && (item.kind !== 'movie' || !arrivals.data?.ids.has(item.id)))
          return false;
        const k = titleKey(item);
        if (hasPeople && !friends.data?.[filters.people]?.has(k)) return false;
        if (
          filters.sender &&
          ![...(recommendations.data ?? [])].some(
            ([id, r]) => (filters.sender === 'all' || id === filters.sender) && r.keys.has(k),
          )
        )
          return false;
        if (filters.availableDate && (item.kind !== 'movie' || !available.data?.has(item.id))) return false;
        if (
          hasServices &&
          (!services.data ||
            !serviceMatch(services.data.options.get(k) ?? [], services.data.saved, filters))
        )
          return false;
        return true;
      })
    : items;
  function change(patch: Partial<WatchlistFilters>) {
    set((old) => ({ ...old, ...patch }));
  }
  const notice = issue ? (
    <ErrorState message={issue.error} retry={issue.retry} />
  ) : loading ? (
    <p role="status">Checking your saved titles…</p>
  ) : arrivals.data?.needsServices ? (
    <Link className="fx-text-button" to="/app/settings">
      Choose your streaming services
    </Link>
  ) : arrivals.data?.unknown ? (
    <button className="fx-text-button" onClick={arrivals.retry}>
      Retry {arrivals.data.unknown} unavailable release checks
    </button>
  ) : services.data?.failed ? (
    <button className="fx-text-button" onClick={services.retry}>
      Retry {services.data.failed} unavailable service checks
    </button>
  ) : filters.service === 'mine' && !services.data?.saved.length ? (
    <Link className="fx-text-button" to="/app/settings">
      Choose your streaming services
    </Link>
  ) : null;
  const selected = filters.providers ?? [];
  const controls = (
    <>
      <label>
        New releases
        <select
          value={filters.opportunity || ''}
          onChange={(e) =>
            change({
              opportunity:
                e.target.value === 'cinema' ? 'cinema' : e.target.value === 'services' ? 'services' : '',
            })
          }
        >
          <option value="">All release dates</option>
          <option value="services">New on your services</option>
          <option value="cinema">New cinema releases</option>
        </select>
      </label>
      <label>
        Availability
        <select
          value={filters.service || ''}
          onChange={(e) => change({ service: e.target.value, providers: [], includeRentals: false })}
        >
          <option value="">Anywhere</option>
          <option value="mine">On my services</option>
          <option value="choose">Choose services</option>
        </select>
      </label>
      {filters.service === 'choose' && (
        <details className="fxt-providers" open={!selected.length}>
          <summary>Services ({selected.length})</summary>
          {providers.loading ? (
            'Loading services…'
          ) : providers.error ? (
            <ErrorState message={providers.error} retry={providers.retry} />
          ) : (
            providers.data?.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  onChange={(e) =>
                    change({
                      providers: e.target.checked
                        ? [...selected, p.id]
                        : selected.filter((n) => n !== p.id),
                    })
                  }
                />
                {p.name}
              </label>
            ))
          )}
        </details>
      )}
      {hasServices && (
        <label className="fx-check">
          <input
            type="checkbox"
            checked={!!filters.includeRentals}
            onChange={(e) => change({ includeRentals: e.target.checked })}
          />{' '}
          Include rentals
        </label>
      )}
      <label>
        Friends and activity
        <select
          value={filters.people || ''}
          onChange={(e) => change({ people: e.target.value as WatchlistFilters['people'] })}
        >
          <option value="">Any activity</option>
          <option value="watched">Friends watched</option>
          <option value="recommended">Friends recommend</option>
        </select>
      </label>
      <label>
        Recommended by
        <select value={filters.sender || ''} onChange={(e) => change({ sender: e.target.value })}>
          <option value="">Anyone</option>
          <option value="all">Close Friends</option>
          {[...(recommendations.data ?? [])].map(([id, r]) => (
            <option key={id} value={id}>
              {'@'}
              {r.name}
            </option>
          ))}
        </select>
      </label>
      {filters.availableDate && (
        <button className="fx-text-button" onClick={() => change({ availableDate: '' })}>
          Clear availability update
        </button>
      )}
    </>
  );
  return { matches, controls, notice, loading: loading || !!issue };
}
