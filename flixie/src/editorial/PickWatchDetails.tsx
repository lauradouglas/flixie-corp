import { CalendarDays, LockKeyhole } from 'lucide-react';
import type { PickWatchMemory } from '../web/api';
import { Avatar } from '../web/components';
import { diaryDateKey, diaryDateLabel } from '../web/diaryDates';

export function PickWatchDetails({ watch }: { watch: PickWatchMemory }) {
  const day = diaryDateKey(watch.watchedAt);
  return <aside className="fx-pick-watch" aria-label="Your latest diary entry">
    <div className="fx-pick-watch-heading">
      <strong>Your latest diary entry</strong>
      <span className="fx-pick-watch-date"><CalendarDays size={14} aria-hidden="true" />
        {day ? <time dateTime={day}>{diaryDateLabel(day)}</time> : 'No date'}
      </span>
      {watch.watchedAtCinema && <span>At the cinema</span>}
    </div>
    {(watch.companions.length > 0 || watch.externalName) && <div className="fx-pick-watch-company">
      <span>Watched with</span>
      {watch.companions.map(friend => <span key={friend.id} className="fx-pick-watch-person">
        <Avatar person={friend} small />{friend.username}
      </span>)}
      {watch.externalName && <span className="fx-pick-watch-person">{watch.externalName}</span>}
    </div>}
    {watch.notes.trim() && <div className="fx-pick-watch-note">
      <span><LockKeyhole size={13} aria-hidden="true" />Private note</span>
      <p>{watch.notes}</p>
    </div>}
  </aside>;
}
