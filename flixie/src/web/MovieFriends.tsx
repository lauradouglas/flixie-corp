import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronRight, Heart, LockKeyhole, Repeat2, ThumbsUp } from 'lucide-react';
import { Avatar, AvatarLink, Link, Sheet } from './components';
import { movieFriendGroups, type FriendGroup } from './movieFriendGroups';
import { profilePath } from './routing';
import type { FriendOpinion, FriendOpinions } from './titleDetails';

const privacy = <p className="fx-friend-privacy"><LockKeyhole size={14} aria-hidden="true" />Only visible to you</p>;
const people = (n: number) => n + (n === 1 ? ' friend' : ' friends');
const icons = { recommend: ThumbsUp, favourite: Heart, rewatch: Repeat2, watchlist: Bookmark, watched: Check };

function activityLabel(key: keyof typeof icons, n: number) {
  switch (key) {
    case 'recommend': return n + (n === 1 ? ' recommends it' : ' recommend it');
    case 'favourite': return n + ' favourited it';
    case 'rewatch': return n + ' rewatched it';
    case 'watchlist': return 'On ' + n + (n === 1 ? ' watchlist' : ' watchlists');
    case 'watched': return n + ' watched it';
  }
}

export function FriendRows({ friends, close, hideScores }: { hideScores?:boolean; friends: FriendOpinion[]; close?: () => void }) {
  return (
    <ul className="fx-movie-people">
      {friends.map(f => (
        <li key={f.person.id}>
          <Link to={profilePath(f.person.id)} onNavigate={close}>
            <Avatar person={f.person} />
            <span className="fx-movie-person">
              <strong>{f.person.username}</strong>
              <span className="fx-friend-signals">
                {f.recommends && <span className="fx-recommends"><ThumbsUp size={14} />Recommends</span>}
                {f.favourite && <span><Heart size={14} />Favourite</span>}
                {f.watchCount > 1 ? <span><Repeat2 size={14} />Watched {f.watchCount} times</span>
                  : f.watched && <span><Check size={14} />Watched</span>}
                {f.onWatchlist && <span><Bookmark size={14} />On watchlist</span>}
              </span>
            </span>
            {hideScores ? null : f.rating !== null ? <span className="fx-friend-rating">{f.rating}<small>/10</small></span>
              : <span className="fx-movie-unrated">Unrated</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function FriendDirectory({ title, filters, initial, close, hideScores }: {
  hideScores?:boolean;
  title: string; filters: FriendGroup[]; initial: string; close: () => void;
}) {
  const [filter, setFilter] = useState(initial);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(30);
  const group = filters.find(g => g.label === filter) ?? filters[0];
  const sorted = useMemo(() => [...group.friends].sort((a, b) =>
    a.person.username.localeCompare(b.person.username)), [group]);
  const term = query.trim().toLowerCase();
  const matches = sorted.filter(f => f.person.username.toLowerCase().includes(term));

  return (
    <Sheet title={title} description={privacy} onClose={close} className="fx-movie-directory">
      <div className="fx-movie-filter">
        <input type="search" aria-label="Find a friend" placeholder="Find a friend" value={query}
          onChange={event => { setQuery(event.target.value); setLimit(30); }} />
        <select aria-label="Filter friends" value={group.label}
          onChange={event => { setFilter(event.target.value); setLimit(30); }}>
          {filters.map(g => <option key={g.label} value={g.label}>{g.label} ({g.friends.length})</option>)}
        </select>
      </div>
      {matches.length ? <FriendRows hideScores={hideScores} friends={matches.slice(0, limit)} close={close} />
        : <p role="status">No matches. Try another name or change the filter.</p>}
      {matches.length > limit && <button className="fx-text-button" onClick={() => setLimit(n => n + 30)}>
        Show more friends <ArrowRight size={16} />
      </button>}
    </Sheet>
  );
}

function RatingGroups({ groups, open }: { groups: FriendGroup[]; open: (label: string) => void }) {
  return (
    <ul className="fx-movie-grades" aria-label="Friends by rating">
      {groups.map(({ label, friends }) => {
        const [value, scale] = label.split('/');
        return (
          <li key={label}>
            <button className="fx-grade-link" onClick={() => open(label)} aria-haspopup="dialog"
              aria-label={label + ', ' + people(friends.length)}>
              {scale ? <span className="fx-friend-rating">{value}<small>/{scale}</small></span>
                : <span className="fx-movie-unrated">{label}</span>}
            </button>
            <div className="fx-grade-faces">
              {friends.slice(0, 6).map(f => (
                <span key={f.person.id} title={f.person.username}>
                  <AvatarLink person={f.person} />
                </span>
              ))}
            </div>
            <span className="fx-grade-count" aria-hidden="true">{people(friends.length)} <ChevronRight size={17} /></span>
          </li>
        );
      })}
    </ul>
  );
}

export function MovieFriends({ title, opinions,hideScores=false }: { hideScores?:boolean; title: string; opinions: FriendOpinions }) {
  const [ratings, setRatings] = useState(false);
  const [directory, setDirectory] = useState<string | null>(null);
  const { friends, average, ratedCount } = opinions;
  const groups = useMemo(() => movieFriendGroups(friends), [friends]);
  const heading = 'Your friends on ' + title;
  const compact = friends.length <= 3;
  const all = <button className="fx-movie-link fx-movie-all" onClick={() => setDirectory('All friends')} aria-haspopup="dialog">
    See all {people(friends.length)} <ArrowRight size={17} />
  </button>;

  return (
    <section className="fx-title-section fx-title-friends fx-movie-friends" id="title-friends" aria-labelledby="title-friends-heading">
      <div className="fx-friends-heading">
        <div><h2 id="title-friends-heading">{heading}</h2>{privacy}</div>
        {!compact && all}
      </div>
      <div className={!ratings && !compact && groups.activity.length ? 'fx-movie-summary is-split' : 'fx-movie-summary'}>
        <div className="fx-movie-average">
          {hideScores?<strong>Rate this film to reveal scores</strong>:average !== null ? <>
            <span className="fx-friend-average-score">{average.toFixed(1)}<small>/10</small></span>
            <div><strong>Friends’ average</strong>From {ratedCount} {ratedCount === 1 ? 'rating' : 'ratings'}</div>
            <button className="fx-movie-link" aria-expanded={ratings} aria-controls="fx-movie-breakdown"
              aria-label={ratings ? 'Back to activity' : undefined}
              onClick={() => setRatings(value => !value)}>
              {ratings ? <><ArrowLeft size={16} />Activity</> : <>See ratings <ChevronRight size={16} /></>}
            </button>
          </> : <strong>No ratings yet</strong>}
        </div>
        {!ratings && !compact && groups.activity.length > 0 && (
          <ul className="fx-movie-signals">
            {groups.activity.map(({ label, friends: members, key }) => {
              const Icon = icons[key];
              return <li key={key}>
                <button onClick={() => setDirectory(label)} aria-haspopup="dialog">
                  <Icon className={'fx-signal-' + key} size={20} aria-hidden="true" />
                  <span>{activityLabel(key, members.length)}</span>
                  <span className="fx-signal-faces" aria-hidden="true">
                    {members.slice(0, 3).map(f => <Avatar key={f.person.id} person={f.person} />)}
                    {members.length > 3 && <span>+{members.length - 3}</span>}
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul>
        )}
      </div>
      <div id="fx-movie-breakdown">
        {ratings ? <RatingGroups groups={groups.ratings} open={setDirectory} />
          : compact && <FriendRows hideScores={hideScores} friends={friends} />}
      </div>
      {!compact && all}
      {directory && <FriendDirectory hideScores={hideScores} title={heading} filters={groups.filters} initial={directory} close={() => setDirectory(null)} />}
    </section>
  );
}
