import {useState} from 'react';
import {ArrowUpRight, ChevronDown, Play} from 'lucide-react';
import {useSession} from './auth';
import {Sheet} from './components';
import {useLoad} from './hooks';
import type {Film} from './models';
import {titleTrailers} from './titleDetails';

export default function TitleTrailer({film}: {film: Film}) {
  const {api} = useSession();
  const {id, kind, raw} = film;
  // Movie details normally include the trailers. Never block the rest of the
  // page on optional video metadata, or load a third-party player before a tap.
  const inline = kind === 'movie' && Array.isArray(raw.videos);
  const extra = useLoad(`trailers:${kind}:${id}:${inline}`, async signal =>
    inline ? [] : api.trailers(id, kind, signal));
  const trailers = titleTrailers(inline ? raw.videos : extra.data, kind, id);
  const [selection, select] = useState<string | null>(null);
  const selected = trailers.find(item => item.key === selection);
  if (!trailers.length) return null;

  return <div className="fx-trailer-control">
    <button type="button" className="fx-trailer-play" aria-haspopup="dialog"
      onClick={() => select(trailers[0].key)}>
      <Play size={16} fill="currentColor" aria-hidden="true"/>Watch trailer
    </button>
    {selected && <Sheet presentation="modal" className="fx-trailer-player" title={film.title} onClose={() => select(null)}>
      <div className="fx-trailer-content">
        <iframe key={selected.key} title={`${film.title} – ${selected.name}`}
          src={`https://www.youtube-nocookie.com/embed/${selected.key}?autoplay=1&playsinline=1&rel=0`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"/>
        <div className="fx-trailer-options">
          {trailers.length > 1 ?
            <label>Trailers
              <span className="fx-trailer-choice">
                <select value={selected.key} onChange={event => select(event.target.value)}>
                  {trailers.map(({key, name}, index) => <option key={key} value={key}>{index + 1}. {name}</option>)}
                </select>
                <ChevronDown size={18} aria-hidden="true"/>
              </span>
            </label> : <strong>{selected.name}</strong>}
          <a className="fx-text-button" href={`https://www.youtube.com/watch?v=${selected.key}`}
            target="_blank" rel="noopener noreferrer">Open on YouTube <ArrowUpRight size={16} aria-hidden="true"/></a>
        </div>
      </div>
    </Sheet>}
  </div>;
}
