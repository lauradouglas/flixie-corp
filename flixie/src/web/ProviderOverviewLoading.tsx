import {ArrowUpRight} from 'lucide-react';
import {Loading} from './Loading';
import { UkViewingNote } from './UkViewingNote';
import type { Film } from './models';

/** Public first-paint geometry; no authentication or live data is imported. */
export function ProviderOverviewLoading({ film }: { film: Pick<Film, 'id' | 'kind'> }) {
  return <section className="fx-provider-overview" aria-label="Where to watch" aria-busy="true">
    <div className="fx-provider-overview-heading"><div><h3>Where to watch</h3><span>United Kingdom</span></div><a className="fx-text-button" href="/where-to-watch">All options<ArrowUpRight size={14} aria-hidden="true"/></a></div>
    <UkViewingNote film={film} country="GB"/>
    <Loading layout="providers" label="Checking your viewing options…"/>
  </section>;
}
