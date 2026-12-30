import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, ErrorState, Link, Poster, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import type { Film, Person } from './models';
import { titlePath } from './routing';
import type { ProfileList, ListScope, ListVisibility } from './userProfiles';
import {
  listActions,
  listGroups,
  listMembers,
  orderedTitles,
  titleKey,
  type ListFilm,
  type ListDraft,
} from './listManagement';

const access = { PRIVATE: 'Private', FRIENDS: 'Friends', PUBLIC: 'Public' };
const description = (row: ProfileList) =>
  [
    access[row.visibility],
    row.scope === 'GROUP' ? row.groupName : row.scope === 'FRIENDS' ? 'Collaborative' : '',
    !row.isOwner ? 'Shared with you' : '',
  ]
    .filter(Boolean)
    .join(' · ');

function ListRows({ rows, open }: { rows: ProfileList[]; open: (id: string) => void }) {
  return (
    <div className="fx-profile-list-links">
      {rows.map((row) => (
        <button key={row.id} onClick={() => open(row.id)}>
          {!!row.posters.length && (
            <span aria-hidden="true">
              {row.posters.map((url, i) => (
                <img key={i} alt="" src={url} loading="lazy" />
              ))}
            </span>
          )}
          <strong>
            {row.name}
            <small>
              {row.count} {row.count === 1 ? 'title' : 'titles'} · {description(row)}
            </small>
          </strong>
          <ArrowRight size={17} />
        </button>
      ))}
    </div>
  );
}

function ListDirectory({
  rows,
  open,
  create,
}: {
  rows: ProfileList[];
  open: (id: string) => void;
  create: () => void;
}) {
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState('All'),
    [alpha, setAlpha] = useState(false);
  const visible = rows.filter((row) => {
    const privateList = row.scope === 'PERSONAL' && row.visibility === 'PRIVATE';
    return (
      (filter === 'All' || (filter === 'Private') === privateList) &&
      row.name.toLowerCase().includes(q.toLowerCase().trim())
    );
  });
  if (alpha) visible.sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <div className="fx-stat-controls">
        <input
          type="search"
          aria-label="Search lists"
          placeholder="Search lists"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select aria-label="Filter lists" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option>All</option>
          <option>Private</option>
          <option>Shared</option>
        </select>
        <select
          aria-label="Sort lists"
          value={alpha ? 'Name' : 'Recently updated'}
          onChange={(e) => setAlpha(e.target.value === 'Name')}
        >
          <option>Recently updated</option>
          <option>Name</option>
        </select>
      </div>
      <button className="fx-button fx-primary" onClick={create}>
        <Plus size={16} />
        New list
      </button>
      <ListRows rows={visible} open={open} />
      {!visible.length && (
        <p className="fx-muted">
          {rows.length ? 'No matching lists.' : 'Create your first list to start adding films and shows.'}
        </p>
      )}
    </>
  );
}
export function ListEditor({
  row,
  save,
  busy,
  cancel,
}: {
  row?: ProfileList;
  save: (draft: ListDraft) => void;
  busy: boolean;
  cancel: () => void;
}) {
  const { user, api } = useSession();
  const [name, setName] = useState(row?.name || ''),
    [visibility, setVisibility] = useState<ListVisibility>(row?.visibility || 'PRIVATE');
  const [scope, setScope] = useState<ListScope>(row?.scope || 'PERSONAL'),
    [groupId, setGroup] = useState(row?.groupId || '');
  const [ids, setIds] = useState(row?.scope === 'FRIENDS' ? row.participants.map((p) => p.id) : []);
  const [filter, setFilter] = useState('');
  const friends = useLoad('list-friends:' + user!.id + scope, (signal) =>
    scope === 'FRIENDS' ? api.profileFriends(signal) : Promise.resolve([]),
  );
  const groups = useLoad('list-groups:' + user!.id + scope, (signal) =>
    scope === 'GROUP' ? listGroups(api, user!, signal) : Promise.resolve([]),
  );
  const options = [
    ...new Map(
      [...(row?.scope === 'FRIENDS' ? row.participants : []), ...(friends.data || [])].map((p) => [p.id, p]),
    ).values(),
  ];
  const shared = scope !== 'PERSONAL';
  const changedMembers =
    row?.scope === 'FRIENDS' && (scope !== 'FRIENDS' || row.participants.some((p) => !ids.includes(p.id)));
  return (
    <form
      className="fx-memory-form fx-list-form"
      onSubmit={(e) => {
        e.preventDefault();
        save({ name, visibility, scope, groupId, collaboratorIds: ids });
      }}
    >
      <label>
        List name
        <input
          maxLength={100}
          autoFocus
          required
          value={name}
          placeholder="Friday film nights"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Who can add titles?
        <select
          value={scope}
          disabled={row?.scope === 'GROUP'}
          onChange={(e) => {
            const next = e.target.value as ListScope;
            setScope(next);
            if (!row && next !== 'PERSONAL' && visibility === 'PRIVATE') setVisibility('FRIENDS');
          }}
        >
          <option value="PERSONAL">Only me</option>
          <option value="FRIENDS">Me and selected friends</option>
          <option value="GROUP">Members of a group</option>
        </select>
      </label>
      <label>
        Who can see this list?
        <select value={visibility} onChange={(e) => setVisibility(e.target.value as ListVisibility)}>
          <option value="PRIVATE">Private</option>
          <option value="FRIENDS">Friends</option>
          <option value="PUBLIC">Public</option>
        </select>
      </label>
      <p className="fx-muted">
        {visibility === 'PUBLIC'
          ? 'People viewing your public profile can see this list.'
          : visibility === 'FRIENDS'
            ? 'All of your friends can see this list.'
            : 'Only you can see this list.'}{' '}
        {shared &&
          (visibility === 'PRIVATE'
            ? 'Contributors won’t see a private list. Choose Friends or Public to share it.'
            : 'Contributors can add and remove titles.')}
      </p>
      {scope === 'FRIENDS' && (
        <fieldset>
          <legend>Contributors · {ids.length} of 50</legend>
          <input
            type="search"
            aria-label="Find a friend"
            placeholder="Find a friend"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {friends.loading ? (
            <p>Loading friends…</p>
          ) : friends.error ? (
            <ErrorState message={friends.error} retry={friends.retry} />
          ) : !options.length ? (
            <p>Add friends before creating a shared list.</p>
          ) : null}
          {options
            .filter((p) => p.username.toLowerCase().includes(filter.trim().replace(/^@/, '').toLowerCase()))
            .map((p) => (
              <label className="fx-list-person" key={p.id}>
                <Avatar small person={p} />
                {'@'}
                {p.username}
                <input
                  type="checkbox"
                  checked={ids.includes(p.id)}
                  disabled={!ids.includes(p.id) && ids.length >= 50}
                  onChange={(e) => setIds(e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id))}
                />
              </label>
            ))}
        </fieldset>
      )}
      {scope === 'GROUP' &&
        (groups.error ? (
          <ErrorState message={groups.error} retry={groups.retry} />
        ) : (
          <label>
            Group
            <select required value={groupId} onChange={(e) => setGroup(e.target.value)}>
              <option value="">{groups.loading ? 'Loading groups…' : 'Choose a group'}</option>
              {groups.data?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      {(changedMembers || (row?.scope === 'GROUP' && groupId !== row.groupId)) && (
        <p role="status">People you remove will lose editing access. Their titles will stay on the list.</p>
      )}
      <div className="fx-stat-controls">
        <button type="button" className="fx-button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button
          className="fx-button fx-primary"
          disabled={
            busy ||
            !name.trim() ||
            (scope === 'FRIENDS' && (!ids.length || !!friends.error || friends.loading)) ||
            (scope === 'GROUP' && !groups.data?.some((g) => g.id === groupId))
          }
        >
          {busy ? 'Saving…' : row ? 'Save changes' : 'Create list'}
        </button>
      </div>
    </form>
  );
}

function AddTitles({ items, save, busy }: { items: ListFilm[]; save: (selected: Film[]) => void; busy: boolean }) {
  const { api } = useSession();
  const [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [chosen, setChosen] = useState<Film[]>([]);
  useEffect(() => {
    const id = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(id);
  }, [query]);
  const results = useLoad('list-search:' + search, (signal) =>
    search ? api.search(search, signal) : Promise.resolve([]),
  );
  const keys = new Set(items.map(titleKey));
  const selected = new Set(chosen.map(titleKey));
  const titles = [
    ...new Map(
      [...chosen, ...(query.trim() === search ? results.data || [] : [])].map((f) => [titleKey(f), f]),
    ).values(),
  ];
  return (
    <>
      <div className="fx-stat-controls">
        <input
          type="search"
          placeholder="Search films and shows"
          aria-label="Search films and shows"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="fx-button fx-primary" disabled={busy || !chosen.length} onClick={() => save(chosen)}>
          {busy ? 'Adding…' : 'Add ' + chosen.length + ' to list'}
        </button>
      </div>
      {results.error ? (
        <ErrorState message={results.error} retry={results.retry} />
      ) : results.loading || search !== query.trim() ? (
        <p role="status">Searching…</p>
      ) : search && !results.data?.length ? (
        <p>No titles found.</p>
      ) : null}
      <div className="fx-list-choices">
        {titles.map((f) => {
          const key = titleKey(f);
          return (
            <button
              key={key}
              disabled={busy || keys.has(key)}
              aria-pressed={selected.has(key)}
              onClick={() =>
                setChosen(selected.has(key) ? chosen.filter((v) => titleKey(v) !== key) : [...chosen, f])
              }
            >
              <Poster film={f} />
              <strong>
                {f.title}
                <small>
                  {f.kind === 'show' ? 'Show' : 'Film'} {f.releaseDate.slice(0, 4)}
                </small>
              </strong>
              {keys.has(key) ? 'Already added' : selected.has(key) ? <Check /> : <Plus />}
            </button>
          );
        })}
      </div>
    </>
  );
}

function ListContents({
  row,
  items,
  remove,
}: {
  row: ProfileList;
  items: ListFilm[];
  remove: (f: ListFilm) => void;
}) {
  const [sort, setSort] = useState('Recently added'),
    [by, setBy] = useState('');
  const people = new Map<string, Person>();
  for (const item of items) if (item.addedBy) people.set(item.addedBy.id, item.addedBy);
  const sorted = orderedTitles(items, sort, by);
  if (!items.length) return <p className="fx-muted">No films or shows yet.</p>;
  return (
    <>
      <div className="fx-stat-controls">
        <select aria-label="Sort titles" value={sort} onChange={(e) => setSort(e.target.value)}>
          {['Recently added', 'Title', 'Release year', 'Rating', 'Added by'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {people.size > 1 && (
          <select aria-label="Filter by contributor" value={by} onChange={(e) => setBy(e.target.value)}>
            <option value="">All contributors</option>
            {[...people.values()].map((p) => (
              <option key={p.id} value={p.id}>
                {'@'}
                {p.username}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="fx-rank-grid fx-full-ranking">
        {sorted.map((f) => (
          <div key={titleKey(f)}>
            <Link className="fx-profile-film" to={titlePath(f.id, f.kind)}>
              <Poster film={f} />
              <strong>{f.title}</strong>
            </Link>
            <small className="fx-muted">
              {f.kind === 'show' ? 'Show' : 'Film'}
              {f.addedBy ? ' · @' + f.addedBy.username : ''}
            </small>
            {row.canEdit && (
              <button
                className="fx-text-button"
                aria-label={'Remove ' + f.title + ' from list'}
                onClick={() => remove(f)}
              >
                <Trash2 size={14} />
                Remove
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

type Panel = 'directory' | 'detail' | 'create' | 'edit' | 'add' | 'members' | 'remove' | 'delete' | 'leave';
export function MyLists() {
  const { api, user } = useSession();
  const [panel, setPanel] = useState<Panel | null>(null),
    [id, setId] = useState(''),
    [target, setTarget] = useState<ListFilm | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  const pending = useRef(false);
  const lists = useLoad('my-lists:' + user!.id, (s) => api.profileLists(user!.id, 'self', s));
  const rows = [...(lists.data || [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const row = rows.find((r) => r.id === id);
  const items = useLoad('my-list-items:' + user!.id + ':' + id, (s) =>
    id ? api.profileListItems(user!.id, 'self', id, s) : Promise.resolve([]),
  );
  const members = useLoad('list-members:' + user!.id + ':' + (panel === 'members' ? row?.id : ''), (s) =>
    panel === 'members' && row ? listMembers(api, user!, row, s) : Promise.resolve([]),
  );
  const actions = listActions(api, user!);
  const requested=new URLSearchParams(window.location.search).get('list');
  const handled=useRef('');
  useEffect(()=>{
    if(!requested||!lists.data||handled.current===requested)return;
    handled.current=requested;
    if(lists.data.some(r=>r.id===requested))open(requested);
    else {show('directory');setError('This list is no longer available to you.')}
  },[lists.data,requested]);
  function show(next: Panel | null) {
    if (pending.current) return;
    if (next === null || next === 'directory' || next === 'create') setId('');
    setPanel(next);
    setError('');
    setSuccess('');
  }
  function open(id: string) {
    setId(id);
    show('detail');
  }
  async function perform(action: () => Promise<string | void>, message: string, exit = false) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const savedId = await action();
      setSuccess(message);
      setPanel(exit ? 'directory' : 'detail');
      setTarget(null);
      setId(exit ? '' : savedId || id);
      // The active list keeps its ID after a content change. Refresh its titles independently.
      if (panel === 'add' || panel === 'remove') items.retry();
      lists.retry();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const title = !panel
    ? ''
    : {
        directory: 'Your lists',
        create: 'New list',
        detail: row?.name || 'Your list',
        edit: 'Edit list',
        add: 'Add films and shows',
        members: 'List members',
        delete: 'Delete list?',
        leave: 'Leave list?',
        remove: 'Remove title?',
      }[panel];
  const back = panel === 'detail' || panel === 'create' ? 'directory' : 'detail';
  const confirm = panel === 'delete' || panel === 'remove' || panel === 'leave';
  return (
    <section className="fx-profile-section">
      <div className="fx-month-bar">
        <h2>Your lists</h2>
        <button className="fx-text-button" onClick={() => show('create')}>
          <Plus size={16} />
          New list
        </button>
      </div>
      {lists.error ? (
        <ErrorState message={lists.error} retry={lists.retry} />
      ) : lists.loading ? (
        <p role="status">Loading lists…</p>
      ) : rows.length ? (
        <>
          <ListRows rows={rows.slice(0, 3)} open={open} />
          <button className="fx-text-button" onClick={() => show('directory')}>
            Manage lists ({rows.length}) <ArrowRight size={16} />
          </button>
        </>
      ) : (
        <p className="fx-muted">Keep films and shows together in a list, on your own or with friends.</p>
      )}
      {panel && (
        <Sheet
          key={panel}
          wide={panel === 'detail' || panel === 'directory'}
          title={title}
          onClose={() => show(null)}
          dismissible={!busy}
          className="fx-list-sheet"
        >
          {panel !== 'directory' && !confirm && (
            <button className="fx-text-button" disabled={busy} onClick={() => show(back)}>
              <ArrowLeft size={16} />
              {back === 'directory' ? 'Your lists' : 'Back to list'}
            </button>
          )}
          {success && <p role="status">{success}</p>}
          {error && (
            <p role="alert" className="fx-form-error">
              {error}
            </p>
          )}
          {panel === 'create' ? (
            <ListEditor
              busy={busy}
              save={(d) => perform(() => actions.save(d), 'List created.')}
              cancel={() => show(null)}
            />
          ) : lists.loading ? (
            <p role="status">Refreshing lists…</p>
          ) : lists.error ? (
            <ErrorState message={lists.error} retry={lists.retry} />
          ) : panel === 'directory' ? (
            <ListDirectory rows={rows} open={open} create={() => show('create')} />
          ) : !row ? (
            <ErrorState message="This list is no longer available." retry={lists.retry} />
          ) : panel === 'edit' && row.isOwner ? (
            <ListEditor
              busy={busy}
              row={row}
              save={(d) => perform(() => actions.save(d, row), 'Changes saved.')}
              cancel={() => show('detail')}
            />
          ) : confirm ? (
            <>
              <p>
                {panel === 'remove'
                  ? 'Remove “' +
                    target?.title +
                    '” from “' +
                    row.name +
                    '”? Your watch history will stay the same.'
                  : panel === 'delete'
                    ? '“' + row.name + '” will be deleted for everyone. This can’t be undone.'
                    : 'You’ll lose editing access to “' + row.name + '”. The titles you added will stay.'}
              </p>
              <div className="fx-stat-controls">
                <button className="fx-button" disabled={busy} onClick={() => show('detail')}>
                  Cancel
                </button>
                <button
                  className="fx-button fx-primary"
                  disabled={busy}
                  onClick={() => {
                    if (panel === 'remove' && target)
                      void perform(() => actions.remove(row, target), 'Title removed.');
                    if (panel === 'delete') void perform(() => actions.delete(row), 'List deleted.', true);
                    if (panel === 'leave') void perform(() => actions.leave(row), 'You left the list.', true);
                  }}
                >
                  {busy
                    ? 'Saving…'
                    : panel === 'remove'
                      ? 'Remove title'
                      : panel === 'delete'
                        ? 'Delete list'
                        : 'Leave list'}
                </button>
              </div>
            </>
          ) : panel === 'members' ? (
            <>
              <p>{description(row)}</p>
              {members.loading && <p role="status">Loading members…</p>}
              {members.error && <ErrorState message={members.error} retry={members.retry} />}
              {members.data?.map((p) => (
                <div className="fx-list-person" key={p.id}>
                  <Avatar person={p} />
                  {'@'}
                  {p.username}
                  {p.id === row.ownerId ? ' · Owner' : ''}
                </div>
              ))}
              {row.isOwner && row.scope === 'FRIENDS' && (
                <button className="fx-button" onClick={() => show('edit')}>
                  Manage contributors
                </button>
              )}
            </>
          ) : items.loading ? (
            <p role="status">Loading titles…</p>
          ) : items.error ? (
            <ErrorState message={items.error} retry={items.retry} />
          ) : panel === 'add' && row.canEdit ? (
            <AddTitles
              items={items.data || []}
              save={(films) => perform(() => actions.add(row, films), 'Titles added.')}
              busy={busy}
            />
          ) : (
            <>
              <p className="fx-muted">
                {description(row)} · {items.data?.length || 0} titles
              </p>
              <div className="fx-stat-controls">
                {row.canEdit && (
                  <button className="fx-button fx-primary" onClick={() => show('add')}>
                    <Plus size={16} />
                    Add titles
                  </button>
                )}
                {row.isOwner && (
                  <button className="fx-button" onClick={() => show('edit')}>
                    Edit list
                  </button>
                )}
                {row.scope !== 'PERSONAL' && (
                  <button className="fx-button" onClick={() => show('members')}>
                    <Users size={16} />
                    Members
                  </button>
                )}
                <button
                  aria-label="Refresh list"
                  className="fx-icon-button"
                  onClick={() => {
                    items.retry();
                    lists.retry();
                  }}
                >
                  <RefreshCw size={16} />
                </button>
              </div>
              <ListContents
                row={row}
                items={items.data || []}
                remove={(f) => {
                  setTarget(f);
                  show('remove');
                }}
              />
              {row.isOwner ? (
                <button className="fx-text-button fx-list-danger" onClick={() => show('delete')}>
                  Delete list
                </button>
              ) : (
                row.scope === 'FRIENDS' &&
                row.canEdit && (
                  <button className="fx-text-button fx-list-danger" onClick={() => show('leave')}>
                    Leave list
                  </button>
                )
              )}
            </>
          )}
        </Sheet>
      )}
    </section>
  );
}
