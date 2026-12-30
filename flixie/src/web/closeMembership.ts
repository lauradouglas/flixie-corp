import { object, person, text, list } from './models';
export function readMembership(raw: unknown) {
  const data = object(raw);
  if (!Array.isArray(data.requests) || !Array.isArray(data.friends))
    throw Error('Could not check Close Friends.');
  return {
    friends: data.friends.map(person).filter((p) => p.id),
    legacy: list(data.legacy)
      .map(person)
      .filter((p) => p.id),
    requests: data.requests.map(object).flatMap((row) => {
      const user = person(row.user),
        id = text(row.id);
      return user.id && id && typeof row.incoming === 'boolean'
        ? [{ id, user, incoming: row.incoming }]
        : [];
    }),
  };
}
