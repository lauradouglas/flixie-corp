import { useFilmScores } from './filmScores';
import { useState } from 'react';
import { ArrowRight, ChevronLeft, FileUp } from 'lucide-react';
import { useSession } from './auth';
import { Link, ErrorState, Sheet } from './components';
import { object, text, list } from './models';
import { useLoad } from './hooks';
import { episodePreference, useMemberAction } from './memberActions';
import PickerServices from './PickerServices';
import './pick-for-us.css';
const stable = () => {};
const privacy = [
  ['communitySharing', 'Share on Around Flixie', 'Share eligible reviews and activity with the community.'],
  ['communityProfileDetails', 'Public profile details', 'Show your profile details when sharing is on.'],
  [
    'communityProfileGenres',
    'Public favourite genres',
    'Include your favourite genres on your public profile.',
  ],
  ['communityReplyNotifications', 'Replies', 'Notify me about replies to my community posts.'],
  ['communityReactionNotifications', 'Reactions', 'Notify me when people react to my community posts.'],
] as const;
function Switch({
  name,
  description,
  value,
  disabled,
  onChange,
}: {
  name: string;
  description: string;
  value: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="fxt-row">
      <span>
        <strong>{name}</strong>
        <small>{description}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label={name}
        checked={value}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
    </label>
  );
}
function Preferences() {
  const { api, user } = useSession(),
    task = useMemberAction();
  const scores = useFilmScores();
  const [episodes, setEpisodes] = useState(() => episodePreference(user.id));
  const settings = useLoad(user.id, async (signal) =>
    object(await api.request('/community/settings', { signal })),
  );
  const alerts = useLoad(user.id, async (signal) =>
    object(await api.request('/availability-alerts', { signal })),
  );
  return (
    <section>
      <h2>Privacy and notifications</h2>
      {settings.error ? (
        <ErrorState message={settings.error} retry={settings.retry} />
      ) : settings.loading ? (
        <p role="status">Loading preferences…</p>
      ) : (
        privacy.map(([key, name, description]) => (
          <Switch
            key={key}
            {...{ name, description }}
            value={settings.data[key] === true}
            disabled={task.busy}
            onChange={(value) =>
              task.run(async () => {
                const result = object(
                  await api.request('/community/settings', { method: 'PUT', body: { [key]: value } }),
                );
                if (result[key] !== value) throw Error('Could not confirm this setting. Refresh to check.');
                settings.updateData(() => result);
              }, 'Preference saved.')
            }
          />
        ))
      )}
      {alerts.error ? (
        <ErrorState message={alerts.error} retry={alerts.retry} />
      ) : (
        alerts.data && (
          <Switch
            name="Watchlist availability alerts"
            description="Get updates when saved films arrive on your services."
            disabled={task.busy}
            value={alerts.data.enabled === true}
            onChange={(value) =>
              task.run(async () => {
                const result = object(
                  await api.request('/availability-alerts', { method: 'POST', body: { enabled: value } }),
                );
                if (result.enabled !== value) throw Error('Could not confirm alerts. Try again.');
                alerts.updateData(() => result);
              }, 'Alerts updated.')
            }
          />
        )
      )}
      <Switch
        name="Rate films first"
        description="Hide other people’s film scores in this browser until you’ve rated each film. TV scores stay visible."
        value={scores.enabled}
        disabled={task.busy}
        onChange={(on) => task.run(async () => scores.setEnabled(on), 'Preference saved.')}
      />
      {scores.enabled && scores.failed && (
        <button className="fx-text-button" onClick={scores.retry}>
          Scores stay hidden while your ratings are unavailable. Retry
        </button>
      )}
      <Switch
        name="Show unwatched episode details"
        description="Reveal episode titles and descriptions in this browser."
        value={episodes}
        disabled={task.busy}
        onChange={(value) =>
          task.run(async () => {
            localStorage.setItem('flixie:show-episode-details:' + user.id, value ? 'yes' : 'no');
            setEpisodes(value);
          })
        }
      />
      <Feedback task={task} />
    </section>
  );
}
function Feedback({ task }: { task: ReturnType<typeof useMemberAction> }) {
  return task.error ? (
    <p role="alert">{task.error}</p>
  ) : task.notice ? (
    <p role="status">{task.notice}</p>
  ) : null;
}
function Account() {
  const { user, api, identity, signOut, verifyAccount } = useSession(),
    task = useMemberAction();
  const password = identity?.providerData?.some((p) => p.providerId === 'password');
  const [panel, set] = useState<'delete' | 'password' | 'blocks' | ''>('');
  const [confirm, setConfirm] = useState('');
  function open(p: typeof panel) {
    task.clear();
    setConfirm('');
    set(p);
  }
  const blocks = useLoad(panel + user.id, async (signal) =>
    panel === 'blocks'
      ? list(await api.request('/safety/blocks', { signal })).map((r) => object(object(r).blocked))
      : [],
  );
  return (
    <section>
      <h2>Account</h2>
      <div className="fxt-stack">
        <button className="fx-text-button" onClick={() => open('blocks')}>
          Blocked users
        </button>
        {password && (
          <button className="fx-text-button" onClick={() => open('password')}>
            Change password
          </button>
        )}
        <button className="fx-text-button" onClick={() => signOut()}>
          Sign out
        </button>
        <button className="fx-text-button fxt-danger" onClick={() => open('delete')}>
          Delete account
        </button>
      </div>
      {!panel && <Feedback task={task} />}
      {panel === 'blocks' && (
        <Sheet title="Blocked users" onClose={() => open('')} dismissible={!task.busy}>
          {blocks.error ? (
            <ErrorState message={blocks.error} retry={blocks.retry} />
          ) : blocks.loading ? (
            <p>Checking blocked users…</p>
          ) : blocks.data.length ? (
            blocks.data.map((person) => (
              <div className="fxt-row" key={text(person.id)}>
                {'@'}
                {text(person.username)}
                <button
                  className="fx-button"
                  disabled={task.busy}
                  onClick={() =>
                    task.run(async () => {
                      await api.request('/safety/blocks/' + encodeURIComponent(text(person.id)), {
                        method: 'DELETE',
                      });
                      blocks.retry();
                    })
                  }
                >
                  Unblock
                </button>
              </div>
            ))
          ) : (
            <p>No blocked users.</p>
          )}
          <Feedback task={task} />
        </Sheet>
      )}
      {(panel === 'delete' || panel === 'password') && (
        <Sheet
          title={panel === 'delete' ? 'Delete account' : 'Change password'}
          dismissible={!task.busy}
          onClose={() => open('')}
        >
          <form
            className="fxt-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              task.run(
                async () => {
                  if (!identity || identity.uid !== user.externalId) throw Error('Please sign in again.');
                  if (panel === 'delete' && confirm !== 'DELETE') return;
                  if (!verifyAccount) throw Error('Sign in again to verify your identity.');
                  await verifyAccount(
                    String(form.get('current') ?? ''),
                    panel === 'password' ? String(form.get('new')) : undefined,
                  );
                  if (panel === 'password') {
                    open('');
                    return;
                  }
                  api.assertIdentity(user.externalId);
                  const result = object(
                    await api.request('/users/' + encodeURIComponent(user.id) + '/delete-account', {
                      method: 'POST',
                      body: {},
                    }),
                  );
                  if (result.deleted !== true)
                    throw Error('Couldn’t confirm deletion. Check your account before retrying.');
                  await signOut();
                },
                panel === 'password' ? 'Password changed.' : '',
              );
            }}
          >
            {panel === 'delete' && (
              <p>
                Deleting @<strong>{user.username}</strong> permanently removes your account and Flixie data.
                This cannot be undone.
              </p>
            )}
            {password ? (
              <label>
                Current password
                <input name="current" type="password" autoComplete="current-password" required />
              </label>
            ) : (
              <p>Confirm with your sign-in provider to continue.</p>
            )}
            {panel === 'delete' ? (
              <label>
                Type DELETE to confirm
                <input
                  autoComplete="off"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            ) : (
              <label>
                New password
                <input name="new" type="password" autoComplete="new-password" minLength={6} required />
              </label>
            )}
            <Feedback task={task} />
            <button
              className={panel === 'delete' ? 'fx-button fxt-danger' : 'fx-button fx-primary'}
              disabled={task.busy || (panel === 'delete' && confirm !== 'DELETE')}
            >
              {task.busy
                ? 'Checking…'
                : panel === 'delete'
                  ? 'Permanently delete my account'
                  : 'Save password'}
            </button>
          </form>
        </Sheet>
      )}
    </section>
  );
}
function Genres() {
  const { api, user } = useSession(),
    task = useMemberAction();
  const [draft, set] = useState<number[] | null>(null);
  const source = useLoad(user.id, async (signal) => {
    const [raw, profile] = await Promise.all([
      api.request('/utils/genres', { signal }),
      api.userProfile('me', signal),
    ]);
    const options = list(raw)
      .map((r) => ({ id: Number(object(r).id), name: text(object(r).name) }))
      .filter((g) => g.id > 0 && g.name);
    return { options, ids: options.filter((g) => profile.genres.includes(g.name)).map((g) => g.id) };
  });
  const ids = draft ?? source.data?.ids ?? [];
  return (
    <div>
      <h3>Favourite genres</h3>
      {source.error ? (
        <ErrorState message={source.error} retry={source.retry} />
      ) : (
        <div className="fxt-line">
          {source.data?.options.map((g) => (
            <button
              className="fx-button"
              aria-pressed={ids.includes(g.id)}
              disabled={task.busy}
              key={g.id}
              onClick={() => set(ids.includes(g.id) ? ids.filter((id) => id !== g.id) : [...ids, g.id])}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}
      {draft && (
        <button
          className="fx-button fx-primary"
          disabled={task.busy}
          onClick={() =>
            task.run(async () => {
              await api.request('/users/' + user.id + '/genres/favorites', {
                method: 'POST',
                body: { genreIds: draft },
              });
              source.updateData((d) => ({ ...d, ids: draft }));
              set(null);
            }, 'Favourite genres saved.')
          }
        >
          Save genres
        </button>
      )}
      <Feedback task={task} />
    </div>
  );
}
export default function MemberSettings() {
  return (
    <div className="fxt-page">
      <Link className="fx-text-button" to="/app/profile">
        <ChevronLeft size={17} />
        Your profile
      </Link>
      <h1>Settings</h1>
      <div className="fxt-columns">
        <div>
          <Preferences />
          <Account />
        </div>
        <div>
          <section>
            <h2>Your library</h2>
            <Link className="fxt-row" to="/app/import">
              <FileUp />
              <span>
                <strong>Import ratings and watchlist</strong>
                <small>From Letterboxd or IMDb</small>
              </span>
              <ArrowRight />
            </Link>
            <Link className="fxt-row" to="/app/collections">
              <span>Flixie collections</span>
              <ArrowRight />
            </Link>
          </section>
          <section>
            <h2>Viewing preferences</h2>
            <PickerServices onState={stable} />
            <Genres />
          </section>
        </div>
      </div>
    </div>
  );
}
