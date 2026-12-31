import {useRef, useState} from 'react';
import {CircleCheck, Clock, UsersRound} from 'lucide-react';
import {useSession} from './auth';
import {Avatar, ErrorState, Link, Sheet} from './components';
import {errorMessage, useLoad} from './hooks';
import type {Film} from './models';
import type {PageActions} from './pages';

export function WatchSoon({film, actions}: {film: Film; actions: PageActions}) {
  const {api, user} = useSession();
  const uid = user!.externalId;
  const state = useLoad('soon:' + uid + ':' + film.id, async () => {
    const titles = await api.watchSoon();
    return titles.some(item => item.id === film.id);
  });
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (busy || state.data === undefined) return;
    setBusy(true);
    try {
      api.assertIdentity(uid);
      await api.priority(film.id, !state.data);
      api.assertIdentity(uid);
      state.updateData(value => !value);
      actions.refreshLibrary?.();
    } catch (reason) { actions.toast(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  const Icon = state.data ? CircleCheck : Clock;
  return <button type="button" className="fx-text-button fx-title-soon" disabled={busy || state.loading}
    aria-pressed={state.data} onClick={state.error ? state.retry : toggle}>
    <Icon size={18} aria-hidden="true"/>
    {state.error ? 'Retry Watch soon' : busy ? 'Saving…' : state.data ? 'Watching soon' : 'Watch soon'}
  </button>;
}

type Props = {film: Film; actions: PageActions; saved?: boolean; disabled: boolean};
export function SaveForUs({film, actions, saved, disabled}: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="fx-button fx-title-together" disabled={disabled} aria-haspopup="dialog"
      onClick={() => {
        setOpen(true);
        if (!saved) void actions.save(film, true);
      }}>
      <UsersRound size={22} aria-hidden="true"/>Save for us
    </button>
    {open && <FriendPicker film={film} actions={actions} saved={saved} disabled={disabled} close={() => setOpen(false)}/>}
  </>;
}

function FriendPicker({film, actions, saved, disabled, close}: Props & {close: () => void}) {
  const {api, user} = useSession();
  const uid = user!.externalId;
  const friends = useLoad('close:' + uid, signal => api.closeDirectory(uid, signal));
  const [selected, select] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const draft = useRef('');
  const friend = friends.data?.friends.find(person => person.id === selected);
  const pair = useLoad('pair:' + uid + ':' + selected, signal => selected
    ? api.pairCollection(uid, selected, signal) : Promise.resolve(null));
  const same = (item: Film) => item.kind === film.kind && item.id === film.id;
  const existing = pair.data?.pending.some(row => same(row.film)) ||
    pair.data?.agreed.some(same) || pair.data?.together.some(same);
  async function send() {
    if (!saved || !friend || !pair.data || existing || busy || disabled) return;
    setBusy(true);
    setError('');
    try {
      draft.current ||= crypto.randomUUID();
      await api.changePair(uid, friend.id, {film, draft: draft.current, note: note.trim()});
      api.assertIdentity(uid);
      actions.toast('Suggestion sent to ' + (friend.firstName || friend.username));
      close();
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  return <Sheet title="Save for us" description={film.title} onClose={close} dismissible={!busy}>
    <div className="fx-title-pair-picker">
      {!saved && (disabled ? <p role="status">Saving to your Watchlist…</p> :
        <button type="button" className="fx-text-button" onClick={() => void actions.save(film, true)}>Retry saving to Watchlist</button>)}
      {friends.loading ? <p role="status">Checking Close Friends…</p> :
        friends.error ? <ErrorState message={friends.error} retry={friends.retry}/> :
        !friends.data?.friends.length ? <>
          <p>You can suggest a title once you and a friend have both added each other to Close Friends.</p>
          <Link to="/app/friends?tab=close" className="fx-text-button" onNavigate={close}>Manage Close Friends</Link>
        </> : <>
          <p>Who would you like to watch this with?</p>
          {friends.data.friends.map(person =>
            <button className="fx-pair-person" type="button" key={person.id} disabled={busy}
              aria-pressed={selected === person.id} onClick={() => {select(person.id); draft.current = ''; setError('');}}>
              <Avatar person={person}/>{person.firstName || person.username}
              {selected === person.id && <CircleCheck size={18} aria-hidden="true"/>}
            </button>)}
          {pair.error ? <ErrorState message={pair.error} retry={pair.retry}/> :
            existing ? <p role="status">This title is already in Saved for us or has a pending request.</p> : <>
              <label>Message (optional)<input maxLength={120} value={note} disabled={busy}
                onChange={event => {setNote(event.target.value); draft.current = ''; setError('');}}/></label>
              <p className="fx-small fx-muted">It stays on your Watchlist and joins Saved for us if your friend accepts.</p>
              {error && <p role="alert">{error}</p>}
              <button className="fx-button fx-primary" type="button" disabled={!saved || !friend || !pair.data || disabled || busy}
                onClick={send}>{busy ? 'Sending…' : 'Send suggestion'}</button>
            </>}
        </>}
    </div>
  </Sheet>;
}
