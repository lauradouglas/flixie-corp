import type { FlixieApi } from './api';
import { list, object, text, person, number, type Film, type Account, type Person } from './models';
import type { ProfileList, ListScope, ListVisibility } from './userProfiles';

export interface ListDraft {
  name: string;
  visibility: ListVisibility;
  scope: ListScope;
  groupId: string;
  collaboratorIds: string[];
}
export type ListFilm = Film & { addedBy?: Person; addedAt?: string };
export const titleKey = (f: Film) => f.kind + ':' + f.id;
export function orderedTitles(items: ListFilm[], sort: string, by: string) {
  const score = (f: Film) => number(f.raw.voteAverage) ?? f.score ?? -1;
  return items
    .filter((f) => !by || by === f.addedBy?.id)
    .sort((a, b) => {
      if (sort === 'Title') return a.title.localeCompare(b.title);
      if (sort === 'Release year') return b.releaseDate.localeCompare(a.releaseDate);
      if (sort === 'Rating') return score(b) - score(a);
      if (sort === 'Added by') return (a.addedBy?.username || '').localeCompare(b.addedBy?.username || '');
      return (b.addedAt || '').localeCompare(a.addedAt || '');
    });
}

export function listBody(draft: ListDraft) {
  const name = draft.name.trim();
  if (!name || name.length > 100) throw Error('Choose a name of up to 100 characters.');
  const { scope, visibility } = draft;
  const ids = [...new Set(draft.collaboratorIds)];
  if (scope === 'FRIENDS' && (!ids.length || ids.length > 50)) throw Error('Choose between 1 and 50 friends.');
  if (scope === 'GROUP' && !draft.groupId) throw Error('Choose a group.');
  return {
    name,
    scope,
    visibility,
    ...(scope === 'FRIENDS' ? { collaboratorIds: ids } : {}),
    ...(scope === 'GROUP' ? { groupId: draft.groupId } : {}),
  };
}

export async function listGroups(api: FlixieApi, user: Account, signal: AbortSignal) {
  api.assertIdentity(user.externalId);
  const rows = await api.request('/groups/user/' + encodeURIComponent(user.id), { signal });
  if (!Array.isArray(rows)) throw Error('Couldn’t load your groups.');
  return rows
    .map(object)
    .filter(
      (g) =>
        text(g.id) &&
        list(g.members)
          .map(object)
          .some((m) => m.inviteStatus === 'ACCEPTED' && (object(m.user).id === user.id || m.memberId === user.id)),
    )
    .map((g) => ({ id: text(g.id), name: text(g.name) }));
}

export async function listMembers(api: FlixieApi, user: Account, row: ProfileList, signal: AbortSignal) {
  api.assertIdentity(user.externalId);
  const data = object(
    await api.request(
      '/users/' + encodeURIComponent(user.id) + '/lists/' + encodeURIComponent(row.id) + '/members',
      { signal },
    ),
  );
  if (data.id !== row.id || data.ownerId !== row.ownerId || !Array.isArray(data.members) || data.canEdit !== true)
    throw Error('Couldn’t confirm your access. Refresh the list to try again.');
  return data.members.map(person).filter((p) => p.id);
}

// Keep management scoped to the signed-in member, including shared list writes.
export function listActions(api: FlixieApi, user: Account) {
  const root = '/users/' + encodeURIComponent(user.id) + '/lists';
  const write = async (path: string, method: string, body?: unknown) => {
    api.assertIdentity(user.externalId);
    const data = await api.request(path, { method, body });
    api.assertIdentity(user.externalId);
    return object(data);
  };
  const path = (row: ProfileList, ownerOnly = false) => {
    if (!row.canEdit || (ownerOnly && (!row.isOwner || row.ownerId !== user.id)))
      throw Error('You don’t have access to change this list.');
    return root + '/' + encodeURIComponent(row.id);
  };
  return {
    async save(draft: ListDraft, row?: ProfileList, initial?: Film) {
      if (row?.scope === 'GROUP' && draft.scope !== 'GROUP') throw Error('A group list must stay with a group.');
      const body = {
        ...listBody(draft),
        ...(!row && initial ? { [initial.kind === 'movie' ? 'movieIds' : 'showIds']: [initial.id] } : {}),
      };
      const saved = await write(row ? path(row, true) : root, row ? 'PATCH' : 'POST', body);
      if (
        !text(saved.id) ||
        (row && saved.id !== row.id) ||
        saved.userId !== user.id ||
        saved.name !== body.name ||
        saved.visibility !== body.visibility ||
        saved.scope !== body.scope
      )
        throw Error('Couldn’t confirm the saved list. Refresh your lists before trying again.');
      if (
        initial &&
        !list(saved.items)
          .map(object)
          .some((item) => item[initial.kind + 'Id'] === initial.id && !item.removed)
      )
        throw Error('List created. Refresh to check whether the title was added.');
      return text(saved.id);
    },
    async add(row: ProfileList, films: Film[]) {
      if (!films.length) throw Error('Choose at least one title.');
      const ids = (kind: string) => [...new Set(films.filter((f) => f.kind === kind).map((f) => f.id))];
      const result = await write(path(row) + '/items', 'POST', { movieIds: ids('movie'), showIds: ids('show') });
      const entries = list(result.items).map(object);
      if (
        !films.every((f) =>
          entries.some(
            (i) => !i.removed && i.listId === row.id && (f.kind === 'movie' ? i.movieId : i.showId) === f.id,
          ),
        )
      )
        throw Error('Couldn’t confirm the titles. Refresh this list to check what was added.');
    },
    async remove(row: ProfileList, film: Film) {
      const result = await write(
        path(row) + '/' + (film.kind === 'show' ? 'shows' : 'movies') + '/' + film.id,
        'DELETE',
      );
      if (result.removed !== true) throw Error('Couldn’t confirm removal. Refresh the list to check.');
    },
    async delete(row: ProfileList) {
      await write(path(row, true), 'DELETE');
    },
    async leave(row: ProfileList) {
      if (row.scope !== 'FRIENDS' || row.isOwner || row.ownerId === user.id)
        throw Error('You can’t leave this list.');
      await write(path(row) + '/members/' + encodeURIComponent(user.id), 'DELETE');
    },
  };
}

export async function titleLists(api: FlixieApi, user: Account, film: Film, signal: AbortSignal) {
  api.assertIdentity(user.externalId);
  const [rows, raw] = await Promise.all([
    api.profileLists(user.id, 'self', signal),
    api.request(`/users/${encodeURIComponent(user.id)}/lists/containing/${film.kind}/${film.id}`, { signal }),
  ]);
  const ids = object(raw).listIds;
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw Error('Couldn’t check your lists.');
  return rows.filter((r) => r.canEdit).map((row) => ({ row, includes: ids.includes(row.id) }));
}
