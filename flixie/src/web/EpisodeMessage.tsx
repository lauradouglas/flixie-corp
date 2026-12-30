import { useRef, useState } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './MemberAction';
import { ErrorState, Sheet } from './components';
import { number, object, type JsonObject } from './models';
import type { ShowEpisode } from './showSeasons';

export function EpisodeMessage({ showId, episode }: { showId: number; episode: ShowEpisode }) {
  const [open, set] = useState(false),
    [sent, confirm] = useState(false);
  return (
    <>
      <button className="fx-text-button" onClick={() => set(true)}>
        Message a Close Friend
      </button>
      {sent && <p role="status">Episode message sent.</p>}
      {open && (
        <Sheet
          title={'Season ' + episode.season + ' · Episode ' + episode.number}
          onClose={() => set(false)}
        >
          <Compose
            showId={showId}
            episode={episode}
            sent={() => {
              set(false);
              confirm(true);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
function Compose({ showId, episode, sent }: { showId: number; episode: ShowEpisode; sent: () => void }) {
  const { api, user } = useSession(),
    { run, busy, problem } = useMemberAction();
  const result = useLoad('episode-friends:' + user!.id, (signal) =>
    api.closeDirectory(user!.externalId, signal),
  );
  const [friendId, pick] = useState(''),
    [body, write] = useState(''),
    key = useRef('');
  if (result.error) return <ErrorState message={result.error} retry={result.retry} />;
  if (!result.data) return <p>Loading Close Friends…</p>;
  if (!result.data.friends.length)
    return <p>Invite a Close Friend from their profile to leave messages for each other.</p>;
  return (
    <form
      className="fxt-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!friendId || !body.trim()) return;
        const id = (key.current ||= crypto.randomUUID());
        run(async () => {
          const result = object(
            await api.request('/users/me/close-friends/episode-messages', {
              method: 'POST',
              body: {
                id,
                friendId,
                showId,
                episodeId: episode.id,
                season: episode.season,
                episode: episode.number,
                text: body.trim(),
              },
            }),
          );
          if (result.id !== id) throw Error('Could not confirm delivery. Try again.');
        }, sent);
      }}
    >
      <p>They can only open this message once they’ve watched the episode.</p>
      <label>
        Close Friend
        <select
          required
          disabled={busy}
          value={friendId}
          onChange={(e) => {
            key.current = '';
            pick(e.target.value);
          }}
        >
          <option value="">Choose a friend</option>
          {result.data.friends.map((p) => (
            <option key={p.id} value={p.id}>
              {p.username}
            </option>
          ))}
        </select>
      </label>
      <label>
        Message
        <textarea
          required
          maxLength={240}
          disabled={busy}
          value={body}
          onChange={(e) => {
            key.current = '';
            write(e.target.value);
          }}
        />
      </label>
      {problem}
      <button className="fx-button fx-primary" disabled={busy || !friendId || !body.trim()}>
        Send message
      </button>
    </form>
  );
}
export function LockedEpisode({ item, refresh }: { item: JsonObject; refresh: () => void }) {
  const { api, user } = useSession(),
    { busy, run, problem } = useMemberAction();
  const show = number(item.showId),
    episode = number(item.episodeId);
  return (
    <div>
      <p>
        Locked until you watch season {number(item.season)}, episode {number(item.episode)}.
      </p>
      {show && episode && (
        <button
          className="fx-button"
          disabled={busy}
          onClick={() =>
            run(() => api.setEpisodeProgress(user!.externalId, user!.id, show, episode, true), refresh)
          }
        >
          Mark watched to unlock
        </button>
      )}
      {problem}
    </div>
  );
}
