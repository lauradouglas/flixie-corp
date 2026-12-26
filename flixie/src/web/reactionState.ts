import {object, type Activity} from './models';

export const opinionTypes = new Set(['movie-review', 'movie-rating', 'show-review', 'show-rating']);
const friendTypes = new Set([...opinionTypes, 'watched-movie', 'watched-show', 'show-progress',
  'watchlist-movie', 'watchlist-show', 'favorite-movie', 'favorite-show', 'favorite-person']);

export const reactions = [
  ['❤️', 'Love'], ['👀', 'Interested'], ['🔥', 'Fire'], ['😂', 'Laugh'], ['😮', 'Wow'], ['💯', 'Agree'],
  ['👎', 'Thumbs down'], ['👍', 'Thumbs up'], ['😡', 'Angry'], ['🌶️', 'Spicy'], ['😭', 'Cry'], ['🤨', 'Sceptical'],
] as const;

export type ReactionTarget = {ownerId: string; activityType: string; activityId: string; community: boolean};
export function activityTarget(item: Activity, community: boolean): ReactionTarget | null {
  const activityType = item.kind.replaceAll('_', '-');
  if (!item.film || !item.id || !item.person.id || !(community ? opinionTypes : friendTypes).has(activityType)) return null;
  return {ownerId: item.person.id, activityType, activityId: item.id, community};
}

export function reactionKey({ownerId, activityType, activityId, community}: ReactionTarget) {
  return JSON.stringify([ownerId, activityType, activityId, community]);
}

export type ReactionSummary = {counts: Record<string, number>; mine: string | null};
export function reactionSummary(value: unknown): ReactionSummary {
  const row = object(value), raw = object(row.counts);
  const counts: Record<string, number> = {};
  for (const [emoji] of reactions) {
    const count = raw[emoji];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) counts[emoji] = count;
  }
  return {counts, mine: reactions.find(([emoji]) => emoji === row.mine)?.[0] ?? null};
}
