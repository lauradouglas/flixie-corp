import { ArrowDown, Check, CheckCheck } from 'lucide-react';
import { imageUrl, viewDate } from './models';
import { validEpisodeDate, type ShowEpisode } from './showSeasons';

interface Props {
  next?: ShowEpisode;
  scheduled?: ShowEpisode;
  reveal: boolean;
  busy: number | 'season' | null;
  onWatch: (episode: ShowEpisode) => void;
  onJump: (episode: ShowEpisode) => void;
}

export function EpisodePosition({season, episode}: {season: number; episode: number}) {
  return <>You’re on <span>season {season},</span> <span>episode {episode}</span></>;
}

export default function CurrentEpisode({next, scheduled, reveal, busy, onWatch, onJump}: Props) {
  if (!next) {
    return <div className="fx-current-episode" aria-live="polite">
      <h3><CheckCheck size={20} aria-hidden="true"/>You’re all caught up</h3>
      {scheduled && <p className="fx-muted fx-small">
        Season {scheduled.season}, episode {scheduled.number} · {validEpisodeDate(scheduled.date)
          ? `Airs ${viewDate(scheduled.date)}` : 'Air date to be announced'}
      </p>}
    </div>;
  }
  const art = reveal ? imageUrl(next.still, 'w500') : undefined;
  const title = reveal && next.name;
  return <div className="fx-current-episode">
    <div className="fx-current-info" aria-live="polite" aria-atomic="true">
      {art && <img src={art} alt="" loading="lazy"/>}
      <div>
        <h3><EpisodePosition season={next.season} episode={next.number}/></h3>
        {(title || !!next.runtime) && <p className="fx-small fx-muted">
          {title}{title && !!next.runtime && ' · '}{!!next.runtime && <span>{next.runtime} min</span>}
        </p>}
      </div>
    </div>
    <div className="fx-current-actions">
      <button className="fx-button fx-primary" type="button" disabled={busy !== null}
        aria-label={`Mark watched, season ${next.season}, episode ${next.number}`} onClick={() => onWatch(next)}>
        <Check size={17} aria-hidden="true"/>{busy === next.id ? 'Saving…' : 'Mark watched'}
      </button>
      <button className="fx-text-button" type="button" disabled={busy !== null}
        onClick={() => onJump(next)}>Go to episode <ArrowDown size={16} aria-hidden="true"/></button>
    </div>
  </div>;
}
