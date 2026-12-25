import {useState} from 'react';
import {SmilePlus} from 'lucide-react';
import {useSession} from './auth';
import {reactions, type ReactionSummary, type ReactionTarget} from './reactionState';

export function ActivityReactions({target, summary, viewer, onChange}: {
  target: ReactionTarget; summary: ReactionSummary; viewer: string; onChange: (next: ReactionSummary) => void;
}) {
  const {api} = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const own = viewer === target.ownerId;
  async function select(emoji: string) {
    if (busy || own) return;
    setBusy(true);
    setError(false);
    try {
      onChange(await api.reactToActivity(target, summary.mine === emoji ? null : emoji));
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (own && !Object.keys(summary.counts).length) return null;
  return <div className="fx-feed-reactions" role="group" aria-label="Reactions" aria-busy={busy}
    onKeyDown={event => {if (event.key === 'Escape') setOpen(false);}}>
    {!own && <button aria-expanded={open} onClick={() => setOpen(!open)} disabled={busy}>
      <SmilePlus size={17} aria-hidden="true" />React
    </button>}
    {reactions.map(([emoji, name]) => {
      const count = summary.counts[emoji];
      if (!count && !open) return null;
      const content = <><span aria-hidden="true">{emoji}</span>{count || null}</>;
      const label = count ? `${name}, ${count}` : name;
      return own ? <span key={emoji} aria-label={label}>{content}</span>
        : <button key={emoji} aria-label={label} aria-pressed={summary.mine === emoji}
            disabled={busy} onClick={() => select(emoji)}>{content}</button>;
    })}
    {error && <span role="alert">Couldn’t save the reaction. Try again.</span>}
  </div>;
}
