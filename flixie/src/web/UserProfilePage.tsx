import {EditReview} from './EditReview';
import {useFilmScores} from './filmScores';
import {TuneButton} from './PersonalPicks';
import { useEffect, useRef, useState } from 'react';
import {
  Settings,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Eye,
  Crown,
  Heart,
  Popcorn,
  Rocket,
  Image,
  LockKeyhole,
  Pencil,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ReactionPicker, useActivityReactions } from './PhoneHome';
import { useSession } from './auth';
import { Avatar, Empty, ErrorState, Link, Loading, Poster, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { film, viewDate, type Film, type MediaKind } from './models';
import { PersonImage } from './PersonPage';
import { personPath, titlePath } from './routing';
import { AvatarEditor, ProfileEditor } from './ProfileEditors';
import FavouriteRankingEditor from './FavouriteRankingEditor';
import FavouriteSearch from './FavouriteSearch';
import './favourite-membership.css';
import { ProfileConnections, SharedTaste, Gallery, useCloseStatus } from './ProfileConnections';
import { MyLists } from './MyLists';
import { ProfileStats } from './ProfileStats';
import { MemberDiary } from './MemberDiary';
import { badgeLabels, profileCover, publicPreview, type ProfilePost, type UserProfile } from './userProfiles';
import './user-profile.css';
import './watched.css';
import './profile-refresh.css';
import './profile-library.css';

function FavouriteRail({
  title,
  kind,
  items,
  onRank,
  onAdd,
}: {
  title: string;
  kind: MediaKind;
  items: Film[];
  onRank?: () => void;
  onAdd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!items.length && !onAdd) return null;
  const action = onRank ? 'Edit ranking' : 'View ranking';
  return (
    <section className="fx-profile-section fx-profile-favourites">
      <div className="fx-month-bar">
        <h2>{title}</h2>
        {items.length ? (
          <button
            className="fx-text-button"
            aria-haspopup="dialog"
            aria-label={`${action} for ${title.toLowerCase()}`}
            title={onRank ? `Edit favourite ${kind === 'movie' ? 'films' : 'shows'}` : undefined}
            onClick={onRank ?? (() => setOpen(true))}
          >
            {action} <ArrowRight size={15} />
          </button>
        ) : (
          <button className="fx-button" onClick={onAdd}>
            <Plus size={16} />
            Add {kind === 'movie' ? 'films' : 'shows'}
          </button>
        )}
      </div>
      {items.length > 0 && <Gallery films={items} ranked />}
      {onAdd && items.length > 0 && items.length < 10 && <button className="fx-text-button" onClick={onAdd}><Plus size={16}/>Add {kind==='movie'?'films':'shows'}</button>}
      {open && !onRank && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <div className="fx-month-bar">
            <p className="fx-muted">{items.length} of 10 spots filled</p>
          </div>
          <div className="fx-rank-grid fx-full-ranking">
            {items.map((film, index) => (
              <div key={film.id}>
                <Link to={titlePath(film.id, film.kind)} className="fx-profile-film">
                  <Poster film={film} />
                  <strong>
                    <b>{index + 1}</b> {film.title}
                  </strong>
                </Link>
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </section>
  );
}
function Totals({ profile, full = false }: { profile: UserProfile; full?: boolean }) {
  const stats = profile.stats;
  if (!stats) return null;
  const totals = full
    ? [
        [stats.films, 'Films watched'],
        [stats.shows, 'Shows watched'],
        [stats.watchlist, 'Watchlist'],
        [stats.ratings, 'Ratings'],
        [stats.reviews, 'Reviews'],
      ]
    : [
        [stats.films + stats.shows, 'Watched'],
        [stats.watchlist, 'Watchlist'],
        [profile.movies.length + profile.shows.length, 'Favourites'],
      ];
  return (
    <dl className="fx-profile-totals">
      {totals.map(([count, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{count}</dd>
        </div>
      ))}
    </dl>
  );
}
function LibraryExtras({ owner }: { owner: string }) {
  const { api } = useSession();
  const shows = useLoad('profile-continue:' + owner, (signal) => api.continued(owner, signal, 4));
  const recent = useLoad('profile-watches:' + owner, (signal) =>
    api.profileSection(owner, 'activity', null, signal),
  );
  const providers = useLoad('profile-providers:' + owner, (signal) => api.savedProviders(owner, signal));
  const watched = [
    ...new Map(
      (recent.data?.items || [])
        .filter((e) => e.type === 'watched_movie' || e.type === 'watched_show')
        .map((e) => [e.film.kind + e.film.id, e.film]),
    ).values(),
  ].slice(0, 4);
  const continuing = (shows.data || []).slice(0, 4).map((show) => film({ ...show, id: show.showId }, 'show'));
  return (
    <>
      {watched.length > 0 && (
        <section className="fx-profile-section">
          <h2>Recently watched</h2>
          <Gallery films={watched} />
        </section>
      )}
      {continuing.length > 0 && (
        <section className="fx-profile-section">
          <h2>Continue watching</h2>
          <Gallery films={continuing} />
        </section>
      )}
      {!!providers.data?.length && (
        <section className="fx-profile-section">
          <h2>Streaming services</h2>
          <p className="fx-muted">{providers.data.map((p) => p.name).join(' · ')}</p>
        </section>
      )}
    </>
  );
}
function ProfileLists({ profile }: { profile: UserProfile }) {
  const { api } = useSession();
  const [id, setId] = useState('');
  const { id: owner, relationship } = profile;
  const lists = useLoad(`lists:${owner}:${relationship}`, (signal) =>
    api.profileLists(owner, relationship, signal),
  );
  const selected = lists.data?.find((row) => row.id === id);
  if (lists.error) return <ErrorState message="Couldn’t load lists." retry={lists.retry} />;
  if (!lists.data?.length) return null;
  return (
    <section className="fx-profile-section">
      <h2>
        {relationship === 'self' ? 'Your lists' : relationship === 'public' ? 'Public lists' : 'Shared lists'}
      </h2>
      <div className="fx-profile-list-links">
        {lists.data.map((row) => (
          <button type="button" key={row.id} onClick={() => setId(row.id)}>
            {row.posters.length > 0 && (
              <span aria-hidden="true">
                {row.posters.map((url, index) => (
                  <img key={index} alt="" src={url} loading="lazy" />
                ))}
              </span>
            )}
            <strong>
              {row.name}
              <small>
                {row.count} {row.count === 1 ? 'title' : 'titles'}
              </small>
            </strong>
            <ArrowRight size={17} />
          </button>
        ))}
      </div>
      {selected && (
        <Sheet title={selected.name} onClose={() => setId('')}>
          <ProfileListTitles owner={owner} relationship={relationship} id={selected.id} />
        </Sheet>
      )}
    </section>
  );
}
function ProfileListTitles({
  owner,
  relationship,
  id,
}: {
  owner: string;
  relationship: UserProfile['relationship'];
  id: string;
}) {
  const { api } = useSession();
  const items = useLoad(`list:${owner}:${relationship}:${id}`, (signal) =>
    api.profileListItems(owner, relationship, id, signal),
  );
  if (items.loading) return <Loading layout="posterRows" label="Loading titles…" />;
  if (items.error) return <ErrorState message={items.error} retry={items.retry} />;
  return items.data?.length ? <Gallery films={items.data} /> : <p className="fx-muted">No titles yet.</p>;
}

function LatestReview({ id, open }: { id: string; open: () => void }) {
  const { api } = useSession();
  const post = useLoad('latest-review:' + id, (signal) => api.profileSection(id, 'reviews', null, signal)).data
    ?.items[0];
  return post ? (
    <section className="fx-profile-section">
      <div className="fx-month-bar">
        <h2>Latest review</h2>
        <button className="fx-text-button" onClick={open}>
          Reviews <ArrowRight size={16} />
        </button>
      </div>
      <ProfilePostRow post={post} reviews />
    </section>
  ) : null;
}
export function ProfileLibrary({
  profile,
  onRank,
  onAdd,
}: {
  profile: UserProfile;
  onRank?: (kind: MediaKind) => void;
  onAdd?: (kind: MediaKind) => void;
}) {
  return (
    <>
      {!profile.detailsVisible ? (
        <Empty title="Profile details aren’t shared here">
          This member shares their reviews. Their bio and favourites are private.
        </Empty>
      ) : (
        <>
          <FavouriteRail
            title="Favourite films"
            kind="movie"
            items={profile.movies}
            onRank={onRank ? () => onRank('movie') : undefined}
            onAdd={onAdd ? () => onAdd('movie') : undefined}
          />
          <div className="fx-profile-inline-totals">
            <Totals profile={profile} />
          </div>
          <FavouriteRail
            title="Favourite shows"
            kind="show"
            items={profile.shows}
            onRank={onRank ? () => onRank('show') : undefined}
            onAdd={onAdd ? () => onAdd('show') : undefined}
          />
          {profile.people.length > 0 && (
            <section className="fx-profile-section">
              <h2>Favourite people</h2>
              <div className="fx-profile-people">
                {profile.people.map((person) => (
                  <Link key={person.id} to={personPath(person.id)}>
                    <div className="fx-profile-person-art">
                      <PersonImage key={person.portrait} path={person.portrait} alt={person.name} />
                    </div>
                    <strong>{person.name}</strong>
                    <small>{person.department}</small>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {!onAdd && !profile.movies.length && !profile.shows.length && !profile.people.length && (
            <Empty title="No favourites shared yet">
              Their favourite films, TV and people will appear here when added.
            </Empty>
          )}
        </>
      )}
      {profile.genres.length > 0 && (
        <section className="fx-profile-section">
          <h2>Favourite genres</h2>
          <div className="fx-profile-badges">
            {profile.genres.map((genre) => (
              <span key={genre}>{genre}</span>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
const verbs: Record<string, string> = {
  watched_movie: 'Watched',
  watched_show: 'Watched',
  movie_rating: 'Rated',
  show_rating: 'Rated',
  movie_review: 'Reviewed',
  show_review: 'Reviewed',
  watchlist_movie: 'Added to watchlist',
  watchlist_show: 'Added to watchlist',
  favorite_movie: 'Favourited',
  favorite_show: 'Favourited',
};
function ProfilePostRow({
  post,
  entryId,
  edit,
  reviews,
  friend,
  reactions,
}: {
  post: ProfilePost;
  entryId?:string;
  edit?:()=>void;
  reviews: boolean;
  friend?: UserProfile;
  reactions?: ReturnType<typeof useActivityReactions>;
}) {
  const scores=useFilmScores();
  const reviewBody = (
    <>
      {post.title && <h3>{post.title}</h3>}
      <p>{post.body}</p>
    </>
  );
  return (
    <article className="fx-profile-post">
      <Link
        to={titlePath(post.film.id, post.film.kind)}
        className="fx-profile-post-art"
        aria-label={`View ${post.film.title}`}
      >
        <Poster film={post.film} />
      </Link>
      <div className="fx-profile-post-copy">
        <div className="fx-profile-post-title">
          <h2>
            <Link to={titlePath(post.film.id, post.film.kind)}>{post.film.title}</Link>
          </h2>
          {scores.visible(post.film) && post.rating !== null && (
            <span className="fx-score">
              {post.rating}
              <small>/10</small>
            </span>
          )}
        </div>
        <p className="fx-small fx-muted">
          {reviews ? 'Reviewed' : verbs[post.type] || 'Updated'} · {post.film.kind === 'movie' ? 'Film' : 'TV'} ·{' '}
          <time dateTime={post.createdAt}>{viewDate(post.createdAt)}</time>
        </p>
        {!reviews && friend && reactions && (
          <ReactionPicker
            state={reactions}
            item={{
              id: post.id,
              person: friend,
              film: post.film,
              kind: post.type,
              rating: post.rating,
              createdAt: post.createdAt,
            }}
          />
        )}
        {edit&&!entryId&&<button className="fx-text-button" onClick={edit}>Edit review</button>}
        {entryId&&<Link className="fx-text-button" to={'/app/diary?entry='+encodeURIComponent(entryId)}>Edit review</Link>}
        {reviews &&
          (post.containsSpoilers ? (
            <details className="fx-profile-spoiler">
              <summary>Contains spoilers · Show review</summary>
              {reviewBody}
            </details>
          ) : (
            <div className="fx-profile-review-body">{reviewBody}</div>
          ))}
      </div>
    </article>
  );
}
function ProfileFeed({ id, reviews, friend, own=false }: { own?:boolean; id: string; reviews: boolean; friend?: UserProfile }) {
  const { api } = useSession(),
    active = useRef(true);
  const reactions = useActivityReactions(reviews ? undefined : friend?.id);
  const [editing,edit]=useState<ProfilePost>();
  const [updates,apply]=useState(new Map<string,ProfilePost>());
  const [term,search]=useState(''),[oldest,sort]=useState(false);
  const visits=useLoad('review-links:'+id+own,async signal=>{
    if(!own||!reviews)return null;
    const entries=await api.diary(id,false,signal);
    return new Map(entries.filter(e=>e.review).map(e=>[e.review.id,e.id]));
  });
  const first = useLoad(`profile-feed:${id}:${reviews}`, (signal) =>
    api.profileSection(id, reviews ? 'reviews' : 'activity', null, signal),
  );
  const [extra, setExtra] = useState<ProfilePost[]>([]),
    [next, setNext] = useState<string | null | undefined>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const cursor = next === undefined ? first.data?.nextCursor : next;
  const allPages=useLoad('all-reviews:'+id+reviews+Boolean(term.trim()||oldest)+first.data?.nextCursor,async signal=>{
    let cursor=first.data?.nextCursor;
    if(!reviews||(!term.trim()&&!oldest)||!cursor)return null;
    const pages:ProfilePost[]=[],seen=new Set<string>();
    while(cursor){
      if(seen.has(cursor))throw Error('Could not load the remaining reviews.');
      seen.add(cursor);
      const page=await api.profileSection(id,'reviews',cursor,signal);
      pages.push(...page.items);cursor=page.nextCursor;
    }
    return pages
  });
  async function more() {
    if (!cursor || busy) return;
    setBusy(true);
    setError('');
    try {
      const page = await api.profileSection(id, reviews ? 'reviews' : 'activity', cursor);
      if (!active.current) return;
      if (page.nextCursor === cursor) throw new Error('More entries could not be loaded. Try again.');
      setExtra((items) => [...items, ...page.items]);
      setNext(page.nextCursor);
    } catch (e) {
      if (active.current) setError(errorMessage(e));
    } finally {
      if (active.current) setBusy(false);
    }
  }
  if (first.loading)
    return <Loading layout="posterRows" label={reviews ? 'Loading reviews…' : 'Loading activity…'} />;
  if (first.error) return <ErrorState message={first.error} retry={first.retry} />;
  const items = [
    ...new Map([...(first.data?.items ?? []), ...(allPages.data??extra)].map((post) => [`${post.type}:${post.id}`, post])).values(),
  ].map(p=>updates.get(p.type+':'+p.id)??p).filter(p=>!reviews||[p.film.title,p.title,p.body].some(t=>t.toLowerCase().includes(term.trim().toLowerCase())));
  if(oldest)items.reverse();
  return (
    <section className="fx-profile-section" aria-label={reviews ? 'Reviews' : 'Activity'}>
      {reviews&&<div className="fxt-line fxt-review-tools"><label>Search reviews<input type="search" value={term} placeholder="Film, show or review" onChange={e=>search(e.target.value)}/></label><label>Sort<select value={oldest?'old':'new'} onChange={e=>sort(e.target.value==='old')}><option value="new">Newest first</option><option value="old">Oldest first</option></select></label></div>}
      {own&&editing&&<EditReview kind={editing.film.kind} review={editing} close={()=>edit(undefined)} saved={change=>apply(old=>new Map(old).set(editing.type+':'+editing.id,{...editing,...change}))}/>}
      {visits.error&&<button className="fx-text-button" onClick={visits.retry}>Retry review links</button>}
      {allPages.error?<ErrorState message={allPages.error} retry={allPages.retry}/>:allPages.loading&&reviews&&(oldest||term.trim())?<p>Searching reviews…</p>:!items.length&&term.trim()?<p>No matching reviews.</p>:items.length ? (
        items.map((post) => (
          <ProfilePostRow
            key={`${post.type}:${post.id}`}
            post={post}
            edit={own&&reviews?()=>edit(post):undefined}
            entryId={post.film.kind==='movie'?visits.data?.get(post.id):undefined}
            reviews={reviews}
            friend={friend}
            reactions={reactions}
          />
        ))
      ) : (
        <Empty title={reviews ? 'No reviews yet' : 'No activity yet'}>
          {reviews
            ? 'Written film and TV reviews will appear here.'
            : 'Films and TV added, watched and rated will appear here.'}
        </Empty>
      )}
      {error && (
        <p role="alert" className="fx-form-error">
          {error}
        </p>
      )}
      {cursor && !oldest && !term.trim() && (
        <button className="fx-button" disabled={busy} onClick={() => void more()}>
          {busy ? 'Loading…' : error ? 'Try loading more again' : reviews ? 'More reviews' : 'More activity'}
          <ArrowRight size={16} />
        </button>
      )}
    </section>
  );
}
const badgeIcons = {
  FOUNDER: Crown,
  OG_USER: Popcorn,
  VERIFIED: BadgeCheck,
  EARLY_ADOPTER: Rocket,
  FOUNDING_FILM_FRIEND: Heart,
};

function ProfileBadges({ profile, select }: { profile: UserProfile; select: (key: string) => void }) {
  const badges = Object.entries(badgeIcons).filter(([key]) => profile.profileBadges.includes(key));
  if (!badges.length) return null;
  return (
    <div className="fx-profile-badges" role="group" aria-label="Profile badges">
      {badges.map(([key, Icon]) => (
        <button key={key} data-badge={key} onClick={() => select(key)}>
          <Icon size={16} aria-hidden="true" />
          {badgeLabels[key]}
        </button>
      ))}
    </div>
  );
}

export default function UserProfilePage({
  id = 'me',
  revision,
  onPick,
  onSaved,
  onFriendsChanged,
}: {
  id?: string;
  revision: number;
  onPick?: (id: string) => void;
  onSaved?: () => void;
  onFriendsChanged?: () => void;
}) {
  const { api, user } = useSession();
  const result = useLoad(`user-profile:${user!.id}:${id}:${revision}`, (signal) => api.userProfile(id, signal));
  function applyRanking(kind: MediaKind, saved: import('./favouriteRanking').RankedFavourite[]) {
    result.updateData(previous => ({...previous,[kind === 'movie' ? 'movies' : 'shows']:saved.map(item=>item.film)}));
  }
  const [tab, setTab] = useState<'library' | 'activity' | 'reviews' | 'diary' | 'stats'>('library'),
    [editor, setEditor] = useState<'profile' | 'avatar' | 'border' | null>(null),
    [badge, setBadge] = useState('');
  const [ranking, setRanking] = useState<MediaKind | null>(null),
    [rankingSaved, setRankingSaved] = useState('');
  const [adding, setAdding] = useState<MediaKind | null>(null);
  const [preview, setPreview] = useState(false);
  const [diaryWeek, setDiaryWeek] = useState<string>();
  const [diaryMonth, setDiaryMonth] = useState<string>();
  const closeStatus = useCloseStatus(user!.externalId, id, result.data?.relationship === 'friend');
  if (result.loading) return <Loading layout="profile" label="Loading profile…" />;
  if (result.error || !result.data)
    return (
      <>
        <Link className="fx-text-button" to="/app/friends">
          <ArrowLeft size={16} />
          Your friends
        </Link>
        <ErrorState message={result.error || 'This profile is unavailable.'} retry={result.retry} />
      </>
    );
  const profile = preview ? publicPreview(result.data) : result.data,
    self = profile.relationship === 'self',
    friend = profile.relationship === 'friend';
  const cover = profileCover(profile),
    diary = self && tab === 'diary';
  const tabs: [typeof tab, string][] = self
    ? [
        ['library', 'Taste'],
        ['diary', 'Diary'],
        ['activity', 'Activity'],
        ['stats', 'Stats'],
      ]
    : friend
      ? [
          ['library', 'Overview'],
          ['activity', 'Activity'],
          ['reviews', 'Reviews'],
        ]
      : [
          ['library', 'Overview'],
          ['reviews', 'Reviews'],
        ];
  const active = tabs.some(([key]) => key === tab) ? tab : 'library';
  function closeEditor() {
    setEditor(null);
    result.retry();
  }
  return (
    <div className="fx-user-profile fx-refresh">
      {preview && (
        <button
          className="fx-text-button"
          onClick={() => {
            setPreview(false);
            setTab('library');
          }}
        >
          <ArrowLeft size={16} /> Exit public preview
        </button>
      )}
      {diary ? (
        <header className="fx-compact-diary">
          <Avatar person={profile} />
          <h1>My diary</h1>
        </header>
      ) : (
        <header className={`fx-profile-header fx-profile-hero ${cover ? 'has-cover' : ''}`}>
          {cover && (
            <img
              key={cover}
              className="fx-cover-art"
              src={cover}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
          {!self && !preview && (
            <Link className="fx-profile-back fx-icon-button" to="/app/friends" aria-label="Your friends">
              <ArrowLeft />
            </Link>
          )}
          <div className="fx-profile-identity">
            <Avatar large person={profile} />
            <div>
              <div className="fx-profile-name">
                <h1>{profile.firstName || '@' + profile.username}</h1>
                <ProfileBadges profile={profile} select={setBadge} />
              </div>
              <p className="fx-muted">
                {profile.firstName
                  ? '@' + profile.username
                  : profile.createdAt
                    ? 'Joined ' +
                      new Date(profile.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
                    : ''}
              </p>
            </div>
          </div>
          {profile.bio && <p className="fx-profile-bio">{profile.bio}</p>}
          {self ? (
            <div className="fx-profile-actions">
              <button className="fx-button fx-primary" onClick={() => setEditor('profile')}>
                <Pencil size={16} />
                Edit profile
              </button>
              <button
                className="fx-button"
                onClick={() => {
                  setPreview(true);
                  setTab('library');
                }}
              >
                <Eye size={17} />
                Preview
              </button>
              <Link className="fx-button" to="/app/settings" aria-label="Settings"><Settings size={18}/></Link>
              <Link className="fx-button" to="/app/friends" aria-label="Friends">
                <Users size={18} />
              </Link>
            </div>
          ) : (
            !preview && (
              <ProfileConnections
                profile={profile}
                closeStatus={closeStatus}
                refresh={() => {
                  setTab('library');
                  result.retry();
                  onFriendsChanged?.();
                }}
              />
            )
          )}
        </header>
      )}
      <nav className="fx-profile-tabs" aria-label="Profile sections">
        {tabs.map(([key, label]) => (
          <button type="button" key={key} aria-pressed={active === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>
      {rankingSaved && (
        <p role="status" className="fx-ranking-saved">
          {rankingSaved}
        </p>
      )}
      {preview && !profile.sharing ? (
        <Empty title="Your community profile is private">
          Only friends can see your profile details and reviews.
        </Empty>
      ) : active === 'diary' && self ? (
        <MemberDiary
          user={user!}
          revision={revision}
          initialMonth={diaryMonth}
          initialWeek={diaryWeek}
          onSaved={(month, week) => {
            setDiaryWeek(week);
            setDiaryMonth(month);
            (onSaved || result.retry)();
          }}
        />
      ) : active === 'stats' && self ? (
        <>
          <ProfileStats
            profile={profile}
            openDiary={(month) => {
              setDiaryMonth(month);
              setDiaryWeek(undefined);
              setTab('diary');
            }}
          />
          <Totals full profile={profile} />
          <h2>Reviews</h2>
          <ProfileFeed id={profile.id} reviews own={self&&!preview}/>
        </>
      ) : active === 'library' ? (
        <div className="fx-profile-columns">
          <div>
            {friend && <SharedTaste id={profile.id} mutual={!!closeStatus.data?.mutual} onPick={onPick} />}
            <ProfileLibrary
              profile={profile}
              onRank={
                self
                  ? (kind) => {
                      setRankingSaved('');
                      setRanking(kind);
                    }
                  : undefined
              }
              onAdd={self && !ranking ? setAdding : undefined}
            />
            {self ? (
              <MyLists key={profile.id} />
            ) : (
              <ProfileLists key={profile.id + ':' + profile.relationship} profile={profile} />
            )}
          </div>
          <aside>
            <div className="fx-profile-side-totals">
              <Totals profile={profile} />
            </div>
            {self && (
              <>
                <div className="fx-profile-library-links">
                  <Link to="/app/watchlist?view=watched" className="fx-profile-history">
        <span><strong>Watch history</strong><small className="fx-sr-only">{profile.stats ? `${profile.stats.films} ${profile.stats.films === 1 ? 'film' : 'films'} · ${profile.stats.shows} ${profile.stats.shows === 1 ? 'show' : 'shows'}` : 'Your watched films and shows'}</small></span>
        <ArrowRight size={17} aria-hidden="true"/>
      </Link>
                  <Link className="fx-button" to="/app/watchlist">
                    Watchlist
                    <ArrowRight size={16} />
                  </Link>
                  <button className="fx-button" onClick={() => setEditor('avatar')}>
                    <Image size={16} />
                    Change avatar
                  </button>
                  <button className="fx-button" onClick={() => setEditor('border')}>
                    <ShieldCheck size={16} />
                    Avatar border
                  </button>
                </div>
                <div className="fxt-line"><TuneButton/><Link className="fx-text-button" to="/app/collections">Collections</Link></div>
                <LibraryExtras owner={profile.id} />
                <p className="fx-profile-privacy">
                  <LockKeyhole size={15} />
                  {profile.sharing
                    ? 'Your reviews are shared with the community.'
                    : 'Your activity and reviews are shared with friends.'}{' '}
                  <Link className="fx-text-button" to="/app/settings">Manage sharing</Link>
                </p>
              </>
            )}
            <LatestReview id={profile.id} open={() => setTab(self ? 'stats' : 'reviews')} />
          </aside>
        </div>
      ) : (
        <ProfileFeed
          key={`${profile.id}:${active}`}
          id={profile.id}
          friend={friend ? profile : undefined}
          reviews={active === 'reviews'}
        />
      )}
      {adding && self && (
        <FavouriteSearch
          key={`${profile.id}:${adding}`}
          kind={adding}
          favourites={adding==='movie'?profile.movies:profile.shows}
          onClose={() => setAdding(null)}
          onAdded={(saved) => {
            applyRanking(adding,saved);
            setAdding(null);
            setRankingSaved('Added to your favourites.');
          }}
        />
      )}
      {ranking && self && (
        <FavouriteRankingEditor
          key={`${profile.id}:${ranking}`}
          kind={ranking}
          onClose={() => setRanking(null)}
          onAdd={() => {
            setRanking(null);
            setAdding(ranking);
          }}
          onRemoved={(title,saved) => {
            applyRanking(ranking,saved);
            setRankingSaved(`${title} removed from favourites.`);
            setRanking(null);
          }}
          onSaved={(saved) => {
            applyRanking(ranking,saved);
            setRankingSaved(`Favourite ${ranking === 'movie' ? 'film' : 'show'} order saved.`);
            setRanking(null);
          }}
        />
      )}
      {editor === 'profile' && self && <ProfileEditor profile={profile} onClose={closeEditor} />}
      {(editor === 'avatar' || editor === 'border') && self && (
        <AvatarEditor profile={profile} borders={editor === 'border'} onClose={closeEditor} />
      )}
      {badge && (
        <Sheet title={badgeLabels[badge]} onClose={() => setBadge('')}>
          <p>
            This badge belongs to {self ? 'your account' : `@${profile.username}`}. Avatar borders use that
            member’s own earned badges and chosen border.
          </p>
          {self && (
            <button
              className="fx-button"
              onClick={() => {
                setBadge('');
                setEditor('border');
              }}
            >
              Choose your border
            </button>
          )}
        </Sheet>
      )}
    </div>
  );
}
