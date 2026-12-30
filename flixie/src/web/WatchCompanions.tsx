import { useState } from "react";
import { UsersRound, ChevronDown } from "lucide-react";
import { useSession } from "./auth";
import { Avatar } from "./components";
import { useLoad } from "./hooks";

export function WatchCompanions({ selected, externalName, onChange, existing=[] }: {
  existing?:string[];
  selected: string[];
  externalName: string;
  onChange: (selected: string[], externalName: string) => void;
}) {
  const { user, api } = useSession();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [query, setQuery] = useState("");
  const choices = useLoad(`watch-companions:${user?.externalId}:${started}`, signal =>
    started && user ? api.watchCompanionChoices(user.externalId, user.id, signal) : Promise.resolve([]));
  const friends = (choices.data ?? []).filter(p=>!existing.includes(p.id));
  const selectedNames = friends.filter(friend => selected.includes(friend.id)).map(friend => friend.username);
  const matches = friends.filter(friend => friend.username.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="fx-watch-companions">
    <button className="fx-watch-people-toggle" type="button" aria-expanded={open} aria-controls="fx-watch-people"
      onClick={() => { setStarted(true); setOpen(!open); }}>
      <UsersRound size={16} aria-hidden="true" /><span>Watched with</span>
      <span className="fx-watch-people-value">{selectedNames.join(", ") || externalName.trim() || "Add someone"}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <div id="fx-watch-people" className="fx-watch-people">
      {choices.loading ? <p role="status">Loading friends…</p> : choices.error ?
        <p>Friends couldn’t be loaded. <button type="button" className="fx-text-button" onClick={choices.retry}>Try again</button></p> :
        friends.length > 0 && <>
          <label htmlFor="fx-watch-friend-search">Flixie friends</label>
          <input id="fx-watch-friend-search" type="search" value={query} placeholder="Find a friend" onChange={e => setQuery(e.target.value)} />
          <div className="fx-watch-friend-list">
            {matches.map(friend => <label key={friend.id} className="fx-watch-check">
              <input type="checkbox" checked={selected.includes(friend.id)}
                disabled={Boolean(externalName.trim()) || (!selected.includes(friend.id) && selected.length+existing.length >= 20)}
                onChange={e => onChange(e.target.checked ? [...selected, friend.id] : selected.filter(id => id !== friend.id), "")} />
              <Avatar person={friend} small />{friend.username}
            </label>)}
            {matches.length === 0 && <p>No friends match that name.</p>}
          </div>
          {selected.length > 0 && <p>Selected friends will get a prompt to log their watch.</p>}
        </>}
      {!existing.length && selected.length === 0 && <label className="fx-watch-external">
        Someone outside Flixie
        <input type="text" placeholder="Their name" maxLength={80} value={externalName} onChange={e => onChange([], e.target.value)} />
      </label>}
    </div>}
  </div>;
}
