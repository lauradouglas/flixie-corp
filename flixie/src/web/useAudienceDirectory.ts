import { useSession } from './auth';
import { useLoad } from './hooks';
import type { Person } from './models';
import type { PickGroup } from './pickForUs';

interface Directory { friends: Person[]; groups: PickGroup[] }

export function useAudienceDirectory(owner: { uid: string; id: string }, audience: 'solo' | 'friends' | 'group') {
  const { api } = useSession();
  const { data, loading, error, retry } = useLoad<Directory>(
    `audience:${owner.uid}:${owner.id}:${audience}`,
    async signal => {
      if (audience === 'friends') return { friends: await api.profileFriends(signal), groups: [] };
      if (audience === 'group') return { friends: [], groups: await api.pickerGroups(owner.uid, owner.id, signal) };
      return { friends: [], groups: [] };
    },
  );
  return { friends: data?.friends ?? [], groups: data?.groups ?? [], loading: audience !== 'solo' && loading, error, retry };
}
