import { useSession } from './auth';
import { useLoad } from './hooks';
import type { Person } from './models';
import type { GroupChoice, PickGroup } from './pickForUs';

interface Directory { friends: Person[]; groups: GroupChoice[] }

export function useAudienceDirectory(owner: { uid: string; id: string }, audience: 'solo' | 'friends' | 'group', selectedId: string) {
  const { api } = useSession();
  const { data, loading, error, retry } = useLoad<Directory>(
    `audience:${owner.uid}:${owner.id}:${audience}`,
    async signal => {
      if (audience === 'friends') return { friends: await api.profileFriends(signal), groups: [] };
      if (audience === 'group') return { friends: [], groups: await api.pickerGroups(owner.uid, owner.id, signal) };
      return { friends: [], groups: [] };
    },
  );
  const groups = data?.groups ?? [];
  const selected = groups.find(group => group.id === selectedId);
  // Preview faces are neither a membership check nor the full list of potential hosts.
  const members = useLoad(`members:${owner.uid}:${owner.id}:${selected?.id ?? ''}`, signal =>
    selected && !selected.members
      ? api.pickerGroupMembers(owner.uid, owner.id, selected.id, signal)
      : Promise.resolve(null));
  const people = selected?.members ?? members.data;
  const group: PickGroup | null = selected && people ? {id:selected.id, name:selected.name, members:people} : null;
  return {
    friends: data?.friends ?? [], groups, group,
    loading: (audience !== 'solo' && loading) || (!!selected && !selected.members && members.loading),
    error: error || members.error, retry: members.error ? members.retry : retry,
  };
}
