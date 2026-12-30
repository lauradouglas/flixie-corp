import { useState } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './MemberAction';
import { AvatarLink, Link, Sheet, ErrorState } from './components';
import { list, object, text, person, type JsonObject } from './models';
import { profilePath } from './routing';

export function acceptedGroups(raw: unknown, viewer: string) {
  if (!Array.isArray(raw)) throw Error('Could not load your groups.');
  return raw
    .map(object)
    .map((g) => ({
      id: text(g.id),
      name: text(g.name),
      description: text(g.description),
      owner: text(g.ownerId),
      visibility: text(g.visibility),
      abbreviation: text(g.abbreviation),
      members: list(g.members)
        .map(object)
        .map((m) => ({ user: person(m.user), role: text(m.role), accepted: m.inviteStatus === 'ACCEPTED' }))
        .filter((m) => m.user.id),
    }))
    .filter((g) => g.id && g.members.some((m) => m.accepted && m.user.id === viewer));
}
type Group = ReturnType<typeof acceptedGroups>[number];
export function GroupSpace() {
  const { api, user } = useSession();
  const params = new URLSearchParams(window.location.search);
  const [id, pick] = useState(params.get('group') || ''),
    [creating, set] = useState(false);
  const groups = useLoad('groups:' + user.id, async (signal) =>
    acceptedGroups(await api.request('/groups/user/' + encodeURIComponent(user.id), { signal }), user.id),
  );
  const current = groups.data?.find((g) => g.id === id);
  if (groups.error) return <ErrorState message={groups.error} retry={groups.retry} />;
  if (!groups.data) return <p>Loading groups…</p>;
  if (current)
    return (
      <GroupDetail
        key={id}
        group={current}
        back={() => pick('')}
        refresh={groups.retry}
        request={params.get('request')}
      />
    );
  return (
    <>
      <div className="fxt-line">
        <h2>Your groups</h2>
        <button className="fx-button fx-primary" onClick={() => set(true)}>
          Create group
        </button>
      </div>
      {id && <p role="status">This group is no longer available to you.</p>}
      {groups.data.length ? (
        groups.data.map((g) => (
          <button className="fx-profile-line fx-text-button" key={g.id} onClick={() => pick(g.id)}>
            {g.name} · {g.members.filter((m) => m.accepted).length}{' '}
            {g.members.filter((m) => m.accepted).length === 1 ? 'member' : 'members'}
          </button>
        ))
      ) : (
        <p>Create a group to chat with friends and plan your next film night.</p>
      )}
      {creating && (
        <GroupForm
          close={() => set(false)}
          changed={(created) => {
            set(false);
            pick(created);
            groups.retry();
          }}
        />
      )}
    </>
  );
}
function GroupForm({
  group,
  close,
  changed,
}: {
  group?: Group;
  close: () => void;
  changed: (id: string) => void;
}) {
  const { api, user } = useSession(),
    { busy, run, problem } = useMemberAction();
  const [name, setName] = useState(group?.name || ''),
    [description, describe] = useState(group?.description || ''),
    [visibility, setVisibility] = useState(group?.visibility || 'PRIVATE'),
    [abbr, setAbbr] = useState(group?.abbreviation || '');
  return (
    <Sheet title={group ? 'Edit group' : 'Create group'} onClose={close} dismissible={!busy}>
      <form
        className="fxt-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const fields = {
            name: name.trim(),
            description: description.trim(),
            visibility,
            abbreviation: abbr.trim(),
          };
          let id = group?.id;
          run(
            async () => {
              const result = object(
                await api.request(group ? '/groups/' + encodeURIComponent(group.id) : '/groups', {
                  method: group ? 'PUT' : 'POST',
                  body: group
                    ? fields
                    : {
                        ...fields,
                        ownerId: user.id,
                        members: [{ memberId: user.id, role: 'OWNER', inviteStatus: 'ACCEPTED' }],
                      },
                }),
              );
              id = text(result.id);
              if (!id || (group && group.id !== id))
                throw Error('Could not confirm the group. Refresh your groups.');
            },
            () => changed(id),
          );
        }}
      >
        <label>
          Name
          <input value={name} required maxLength={64} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Abbreviation
          <input value={abbr} maxLength={8} onChange={(e) => setAbbr(e.target.value)} />
        </label>
        <label>
          Description
          <textarea value={description} maxLength={500} onChange={(e) => describe(e.target.value)} />
        </label>
        <label>
          Visibility
          <select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
            <option value="PRIVATE">Private</option>
            <option value="PUBLIC">Public</option>
          </select>
        </label>
        {problem}
        <button className="fx-button fx-primary" disabled={!name.trim() || busy}>
          {group ? 'Save changes' : 'Create group'}
        </button>
      </form>
    </Sheet>
  );
}
function GroupDetail({
  group: g,
  back,
  refresh,
  request,
}: {
  group: Group;
  back: () => void;
  refresh: () => void;
  request: string | null;
}) {
  const { api, user } = useSession(),
    { run, busy, problem } = useMemberAction();
  const [tab, set] = useState('Requests'),
    [editing, edit] = useState(false),
    [invite, select] = useState(''),
    [confirm, ask] = useState<{ title: string; member?: string }>();
  const base = '/groups/' + encodeURIComponent(g.id);
  const owner = g.owner === user.id,
    admin = owner || g.members.some((m) => m.user.id === user.id && m.accepted && m.role === 'ADMIN');
  const friends = useLoad(user.id + base + tab, (signal) =>
    admin && tab === 'Members' ? api.profileFriends(signal) : Promise.resolve([]),
  );
  const eligible = friends.data?.filter((f) => !g.members.some((m) => m.user.id === f.id));
  return (
    <>
      <button className="fx-text-button" onClick={back}>
        All groups
      </button>
      <h2>{g.name}</h2>
      {g.description && <p>{g.description}</p>}
      <div className="fxt-line">
        {['Requests', 'Chat', 'Members'].map((t) => (
          <button className="fx-button" key={t} aria-pressed={tab === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Chat' ? (
        <Chat group={g} />
      ) : tab === 'Requests' ? (
        <GroupRequests group={g} selected={request} />
      ) : (
        <>
          <h3>Members</h3>
          {admin && (
            <>
              <button className="fx-text-button" onClick={() => edit(true)}>
                Edit group
              </button>
              {friends.error ? (
                <ErrorState message={friends.error} retry={friends.retry} />
              ) : (
                !!eligible?.length && (
                  <div className="fxt-line">
                    <select
                      aria-label="Friend to invite"
                      value={invite}
                      onChange={(e) => select(e.target.value)}
                    >
                      <option value="">Choose a friend</option>
                      {eligible.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.username}
                        </option>
                      ))}
                    </select>
                    <button
                      className="fx-button"
                      disabled={busy || !invite}
                      onClick={() =>
                        run(
                          () =>
                            api.request(base + '/members', {
                              method: 'POST',
                              body: {
                                members: [{ memberId: invite, role: 'MEMBER', inviteStatus: 'PENDING' }],
                                inviterId: user.id,
                              },
                            }),
                          refresh,
                        )
                      }
                    >
                      Invite
                    </button>
                  </div>
                )
              )}
            </>
          )}
          {g.members.map(({ user: p, role, accepted }) => (
            <div className="fxt-row" key={p.id}>
              <AvatarLink person={p} />
              <Link to={profilePath(p.id)}>{p.username}</Link>
              <span>{accepted ? role.toLowerCase() : 'Invited'}</span>
              {owner && accepted && p.id !== user.id && (
                <button
                  className="fx-text-button"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        api.request(base + '/members/' + encodeURIComponent(p.id) + '/role', {
                          method: 'PUT',
                          body: { roleId: role === 'ADMIN' ? 'MEMBER' : 'ADMIN' },
                        }),
                      refresh,
                    )
                  }
                >
                  {role === 'ADMIN' ? 'Remove admin role' : 'Make admin'}
                </button>
              )}
              {admin && p.id !== user.id && p.id !== g.owner && (owner || role === 'MEMBER') && (
                <button
                  className="fx-text-button"
                  disabled={busy}
                  onClick={() =>
                    ask({ title: 'Remove ' + p.username + ' from ' + g.name + '?', member: p.id })
                  }
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <button
            className="fx-text-button"
            disabled={busy}
            onClick={() =>
              ask(
                owner
                  ? { title: 'Permanently delete ' + g.name + ' for everyone?' }
                  : { title: 'Leave ' + g.name + '?', member: user.id },
              )
            }
          >
            {owner ? 'Delete group' : 'Leave group'}
          </button>
          {editing && <GroupForm group={g} close={() => edit(false)} changed={refresh} />}
          {confirm ? (
            <Sheet title={confirm.title} onClose={() => ask(undefined)} dismissible={!busy}>
              {problem}
              <div className="fxt-line">
                <button className="fx-button" disabled={busy} onClick={() => ask(undefined)}>
                  Cancel
                </button>
                <button
                  className="fx-button"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        api.request(base + (confirm.member ? '/members' : ''), {
                          method: 'DELETE',
                          body: confirm.member ? [confirm.member] : undefined,
                        }),
                      () => {
                        if (!confirm.member || confirm.member === user.id) back();
                        refresh();
                      },
                    )
                  }
                >
                  Confirm
                </button>
              </div>
            </Sheet>
          ) : (
            problem
          )}
        </>
      )}
    </>
  );
}
function GroupRequests({ group, selected }: { group: Group; selected: string | null }) {
  const { api, user } = useSession(),
    { problem, run, busy } = useMemberAction();
  const result = useLoad('requests:' + user.id + group.id, async (signal) => {
    const rows = await api.request('/groups/' + encodeURIComponent(group.id) + '/requests?filter=all', {
      signal,
    });
    if (!Array.isArray(rows)) throw Error('Could not load group requests.');
    return rows
      .map(object)
      .filter((r) => r.groupId === group.id)
      .sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
  });
  if (result.error) return <ErrorState message={result.error} retry={result.retry} />;
  return (
    <section>
      <h3>Watch requests</h3>
      {problem}
      {result.loading ? (
        <p>Loading requests…</p>
      ) : !result.data?.length ? (
        <p>No group requests yet.</p>
      ) : (
        result.data.map((row) => {
          const id = text(row.id),
            candidate = object(row.selectedCandidate),
            title = text(object(row.movie ?? row.show ?? candidate.movie ?? candidate.show).title),
            me = list(row.responses)
              .map(object)
              .find((r) => r.responderId === user.id);
          const active = !['CANCELLED', 'EXPIRED', 'COMPLETED', 'DECLINED'].includes(
            text(row.status).toUpperCase(),
          );
          return (
            <article className="fx-space-item" key={id}>
              <strong>{title || text(row.message) || 'Group film night'}</strong>
              <p>
                {text(object(row.requester).username)} · {text(row.status).toLowerCase()}
              </p>
              {active && id && row.requesterId !== user.id && (
                <div className="fxt-line">
                  {['ACCEPTED', 'DECLINED'].map((status) => (
                    <button
                      key={status}
                      className="fx-button"
                      disabled={busy || me?.status === status}
                      onClick={() =>
                        run(
                          () =>
                            api.request('/groups/request/' + encodeURIComponent(id) + '/response', {
                              method: 'PUT',
                              body: { memberId: user.id, status, response: '' },
                            }),
                          result.retry,
                        )
                      }
                    >
                      {status === 'ACCEPTED' ? 'Accept' : 'Decline'}
                    </button>
                  ))}
                </div>
              )}
            </article>
          );
        })
      )}
      <Link className="fx-button" to="/app/plans">
        Watch Plans
      </Link>
    </section>
  );
}
function Chat({ group }: { group: Group }) {
  const { api, user } = useSession(),
    { busy, problem, run } = useMemberAction();
  const [draft, write] = useState('');
  const conversation = useLoad('chat:' + user.id + group.id, async (signal) => {
    api.assertIdentity(user.externalId);
    const row = object(
      await api.request('/conversations/group', {
        method: 'POST',
        body: { creatorId: user.id, pgGroupId: group.id },
        signal,
      }),
    );
    if (
      !text(row.id) ||
      row.type !== 'group' ||
      row.pgGroupId !== group.id ||
      !list(row.memberIds).includes(user.id)
    )
      throw Error('Group chat is unavailable.');
    return text(row.id);
  });
  const chat = conversation.data;
  const messages = useLoad('group-messages:' + user.id + chat, async (signal) => {
    if (!chat) return [];
    const raw = object(
      await api.request(
        '/conversations/' +
          encodeURIComponent(chat) +
          '/messages?userId=' +
          encodeURIComponent(user.id) +
          '&limit=40',
        { signal },
      ),
    );
    if (!Array.isArray(raw.messages)) throw Error('Could not load messages.');
    return raw.messages.map(object).reverse();
  });
  const issue = [conversation, messages].find((r) => r.error);
  return (
    <section>
      <h3>Group chat</h3>
      {issue ? (
        <ErrorState message={issue.error} retry={issue.retry} />
      ) : (
        <>
          {messages.loading || !chat ? (
            <p>Loading messages…</p>
          ) : messages.data?.length ? (
            messages.data.map((m: JsonObject) => {
              const author = group.members.find((p) => p.user.id === m.senderId)?.user;
              return (
                <article key={text(m.id)} className="fx-space-item">
                  <div className="fxt-line">
                    {author && <AvatarLink small person={author} />}
                    <strong>{author?.username ?? 'Former member'}</strong>
                  </div>
                  <p>{m.type === 'text' ? text(m.text) : 'Shared an item in Flixie'}</p>
                </article>
              );
            })
          ) : (
            <p>Start the conversation.</p>
          )}
          <button className="fx-text-button" onClick={messages.retry}>
            Refresh messages
          </button>
          <form
            className="fxt-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (chat && draft.trim())
                run(
                  () => api.message(user.externalId, user.id, chat, draft),
                  () => {
                    write('');
                    messages.retry();
                  },
                );
            }}
          >
            <label>
              Message {group.name}
              <textarea
                disabled={busy}
                maxLength={2000}
                value={draft}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            {problem}
            <button className="fx-button fx-primary" disabled={!chat || !draft.trim() || busy}>
              Send
            </button>
          </form>
        </>
      )}
    </section>
  );
}
