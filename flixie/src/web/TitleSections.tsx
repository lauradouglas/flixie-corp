import {useFilmScores} from './filmScores';
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Expand,
  Image as ImageIcon,
  LockKeyhole,
  ThumbsUp,
  Users,
} from "lucide-react";
import { useSession } from "./auth";
import { MovieFriends } from "./MovieFriends";
import { AvatarLink, Empty, ErrorState, Link, Sheet, Loading } from "./components";
import { personPath, profilePath } from "./routing";
import { useLoad } from "./hooks";
import { imageUrl, progressLabel, type Film } from "./models";
import type { CastMember, FriendOpinions, TitlePhoto } from "./titleDetails";

function Portrait({ member }: { member: CastMember }) {
  const [failed, setFailed] = useState(false), [loaded, setLoaded] = useState(false);
  const source = imageUrl(member.portrait, "w185");
  return source && !failed ? (
    <img
      src={source}
      alt={`${member.name} portrait`}
      data-loading={!loaded}
      onLoad={() => setLoaded(true)}
      decoding="async"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <div
      className="fx-cast-placeholder"
      role="img"
      aria-label={`No portrait available for ${member.name}`}
    >
      <Users aria-hidden="true" />
    </div>
  );
}
export function CastSection({
  members: preview,
  total,
  film,
  hasMoreCast,
  loading,
  error,
  retry,
}: {
  members: CastMember[];
  total?: number;
  film: Film;
  hasMoreCast?: boolean;
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  const { api } = useSession();
  const [limit, setLimit] = useState(10);
  // A movie preview has only six people. The initial display limit isn't an expansion.
  const needsFull = limit > 10 && (hasMoreCast ||
    (film.kind === 'show' && limit > preview.length && total > preview.length));
  const full = useLoad(`full-cast:${film.kind}:${film.id}:${needsFull}`, signal =>
    needsFull ? api.credits(film.id, film.kind, signal) : Promise.resolve(null));
  const members = full.data?.cast ?? preview;
  const count = full.data?.cast.length ?? (hasMoreCast ? undefined : total ?? preview.length);
  return (
    <section
      className="fx-title-section"
      id="title-cast"
      aria-labelledby="title-cast-heading"
    >
      <div className="fx-section-head">
        <h2 id="title-cast-heading">Cast</h2>
        {members.length > 0 && count != null && (
          <span className="fx-small fx-muted">
            {count} cast members
          </span>
        )}
      </div>
      {loading ? (
        <Loading layout="cast" count={6} label="Loading the cast…" />
      ) : error ? (
        <ErrorState message={error} retry={retry} />
      ) : members.length ? (
        <>
          <div
            className="fx-cast-rail"
            tabIndex={0}
            role="region"
            aria-label="Cast portraits. Scroll to see more."
          >
            {members.slice(0, limit).map((member) => (
              <Link to={personPath(member.id)} key={member.id} aria-label={`View ${member.name}`}>
              <figure className="fx-cast-member">
                <Portrait member={member} />
                <figcaption>
                  <strong>{member.name}</strong>
                  {member.character && <span>{member.character}</span>}
                </figcaption>
              </figure>
              </Link>
            ))}
          </div>
          {needsFull && full.loading ? <Loading layout="cast" label="Loading more cast…"/>
            : needsFull && full.error ? <ErrorState message={full.error} retry={full.retry}/>
            : (count == null || count > limit) && (
            <button
              className="fx-text-button"
              onClick={() => setLimit((value) => value + 20)}
            >
              Show more cast
              <ArrowRight size={16} />
            </button>
          )}
        </>
      ) : (
        <Empty title="Cast details are not available yet">
          Check back later for the people behind this title.
        </Empty>
      )}
    </section>
  );
}
export function FriendsSection({
  film,
  result,
  onSignIn,
}: {
  film: Film;
  result: { data?: {opinions: FriendOpinions} | null; loading: boolean; error: string; retry: () => void };
  onSignIn: () => void;
}) {
  const { user } = useSession();
  const visible = useFilmScores().visible(film);
  const source = result.data?.opinions;
  const opinions = visible || !source ? source : {
    ...source, average: null, ratedCount: 0, friends: source.friends.map(f => ({ ...f, rating: null }))
  };
  if (user && film.kind === "movie" && opinions?.friends.length) {
    return <MovieFriends key={String(visible)} hideScores={!visible} title={film.title} opinions={opinions} />;
  }
  return (
    <section
      className="fx-title-section fx-title-friends"
      id="title-friends"
      aria-labelledby="title-friends-heading"
    >
      <div className="fx-friends-heading">
        <h2 id="title-friends-heading">Your friends on {film.title}</h2>
        {user && <p className="fx-friend-privacy"><LockKeyhole size={14} aria-hidden="true" />Only visible to you</p>}
      </div>
      {!user ? (
        <div className="fx-friend-join">
          <Users size={24} aria-hidden="true" />
          <div>
            <p>See which friends have watched, rated or recommended this.</p>
            <button className="fx-text-button" onClick={onSignIn}>
              Sign in to see your friends
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      ) : result.loading ? (
        <Loading layout="rows" label="Loading your friends’ opinions…" />
      ) : result.error ? (
        <ErrorState message={result.error} retry={result.retry} />
      ) : opinions?.friends.length ? (
        <>
          {(opinions.average !== null || opinions.watchedCount > 0 || opinions.recommendedCount > 0) &&
          <div className="fx-friend-summary">
            {opinions.average !== null && (
              <div className="fx-friend-average">
                <span className="fx-friend-average-score">
                  {opinions.average.toFixed(1)}
                  <small>/10</small>
                </span>
                <p><strong>Friends’ average</strong><span>From {opinions.ratedCount} {opinions.ratedCount === 1 ? "rating" : "ratings"}</span></p>
              </div>
            )}
            <div className="fx-friend-counts">
              {opinions.watchedCount > 0 && (
                <p>
                  <Check size={16} aria-hidden="true" />
                  {opinions.watchedCount} watched
                </p>
              )}
              {opinions.recommendedCount > 0 && (
                <p className="fx-recommends">
                  <ThumbsUp size={16} aria-hidden="true" />
                  {opinions.recommendedCount}{" "}
                  {opinions.recommendedCount === 1
                    ? "recommends it"
                    : "recommend it"}
                </p>
              )}
            </div>
          </div>}
          <ul className="fx-friend-opinions">
            {opinions.friends.map((opinion) => (
              <li key={opinion.person.id}>
                <AvatarLink person={opinion.person} />
                <div>
                  <Link to={profilePath(opinion.person.id)} className="fx-profile-name-link"><strong>{opinion.person.username}</strong></Link>
                  <div className="fx-friend-signals">
                    {!opinion.watched && opinion.progress && <span>{progressLabel(opinion.progress)}</span>}
                    {opinion.watched && (
                      <span>
                        <Check size={13} aria-hidden="true" />
                        Watched
                      </span>
                    )}
                    {opinion.recommends && (
                      <span className="fx-recommends">
                        <ThumbsUp size={13} aria-hidden="true" />
                        Recommends
                      </span>
                    )}
                    {!opinion.watched &&
                      !opinion.recommends &&
                      opinion.rating !== null && <span>Rated</span>}
                  </div>
                </div>
                {opinion.rating !== null && (
                  <span
                    className="fx-friend-rating"
                    aria-label={`${opinion.person.username} rated ${opinion.rating} out of 10`}
                  >
                    {opinion.rating}
                    <small>/10</small>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty title="Be the first in your circle">
          {film.kind === 'show' ? 'When friends start this show, you’ll see their progress here.'
            : 'Your friends’ watches, ratings and recommendations for this title will appear here.'}
        </Empty>
      )}
    </section>
  );
}
function Photo({
  photo,
  title,
  large = false,
}: {
  photo: TitlePhoto;
  title: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Both callers key by photo.id. Resetting on mount can overwrite a cached
  // image's load event and leave its artwork hidden behind the loading style.
  const source = imageUrl(photo.path, large ? "original" : "w780");
  return source && !failed ? (
    <>
      {large && !loaded && <p className="fx-photo-loading" role="status">Loading image…</p>}
      <img
        src={source}
        alt={`${title} ${photo.kind === "poster" ? "poster artwork" : "still"}`}
        data-loading={!loaded}
        decoding="async"
        loading={large ? "eager" : "lazy"}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
    </>
  ) : (
    <div
      className="fx-photo-fallback"
      role="img"
      aria-label="Image unavailable"
    >
      <ImageIcon aria-hidden="true" />
      <span>This image could not be loaded.</span>
    </div>
  );
}
export function PhotosSection({ film }: { film: Film }) {
  const { api } = useSession();
  const result = useLoad(`images:${film.kind}:${film.id}`, signal =>
    api.images(film.id, film.kind, signal, 'detail'));
  const [expanded, setExpanded] = useState(false);
  const gallery = useLoad(`gallery:${film.id}:${expanded}`, signal =>
    expanded ? api.images(film.id, 'movie', signal, 'gallery') : Promise.resolve(null));
  const [filter, setFilter] = useState<TitlePhoto['kind']>('still');
  const [limit, setLimit] = useState(6);
  const [selection, select] = useState<{id: string; step?: number} | null>(null);
  const data = gallery.data ?? result.data;
  const incomplete = !Array.isArray(data) && data?.incomplete;
  const all = Array.isArray(data) ? data : data?.photos ?? [];
  const stills = all.filter(image => image.kind === 'still');
  const posters = all.filter(image => image.kind === 'poster');
  // Backdrops come first, so seeing a poster means all stills are present.
  const moreStills = incomplete && !posters.length;
  const active = !stills.length || (filter === 'poster' && posters.length) ? 'poster' : 'still';
  const photos = active === 'still' ? stills : posters;
  const partial = active === 'still' ? moreStills : incomplete;
  // titlePhotos keys images by type and path, even when gallery order changes.
  const anchor = photos.findIndex(photo => photo.id === selection?.id);
  // Wait for the full set before wrapping at either edge of a preview.
  const selected = anchor < 0 || partial ? anchor :
    (anchor + (selection?.step ?? 0) + photos.length) % photos.length;
  const current = photos[selected];
  function move(direction: number) {
    const next = selected + direction;
    if (partial) setExpanded(true);
    if (partial && !photos[next]) select({id: current.id, step: direction});
    else select({id: photos[(next + photos.length) % photos.length].id});
  }
  function choose(kind: TitlePhoto['kind']) {
    if (kind === 'poster' && incomplete && !posters.length) setExpanded(true);
    setFilter(kind);
    setLimit(6);
    select(null);
  }
  const progress = expanded && (gallery.loading
    ? <Loading layout="photos" label="Loading more images…" />
    : gallery.error && <ErrorState message={gallery.error} retry={gallery.retry} />);
  return (
    <section
      className="fx-title-section"
      id="title-photos"
      aria-labelledby="title-photos-heading"
    >
      <div className="fx-section-head">
        <h2 id="title-photos-heading">Photos &amp; artwork</h2>
        {all.length > 0 && (
          <div className="fx-photo-filters" aria-label="Image type">
            <button
              aria-pressed={active === "still"}
              disabled={!stills.length}
              onClick={() => choose("still")}
            >
              Stills {!moreStills && <span>{stills.length}</span>}
            </button>
            <button
              aria-pressed={active === "poster"}
              disabled={!posters.length && !incomplete}
              onClick={() => choose("poster")}
            >
              Posters {!incomplete && <span>{posters.length}</span>}
            </button>
          </div>
        )}
      </div>
      {result.loading ? (
        <Loading layout="photos" label="Loading photos…" />
      ) : result.error ? (
        <ErrorState message={result.error} retry={result.retry} />
      ) : photos.length ? (
        <>
          <div
            className={`fx-photo-rail ${active === "poster" ? "fx-poster-rail" : ""}`}
            tabIndex={0}
            role="region"
            aria-label="Title images. Scroll to see more."
          >
            {photos.slice(0, limit).map((photo, index) => (
              <button
                className="fx-photo-thumb"
                key={photo.id}
                onClick={() => { setFilter(active); select({id: photo.id}); }}
                aria-label={`Enlarge ${film.title} ${active === "poster" ? "poster" : "still"} ${index + 1}`}
              >
                <Photo photo={photo} title={film.title} />
                <span>
                  <Expand size={15} aria-hidden="true" />
                  View image
                </span>
              </button>
            ))}
          </div>
          {!current && progress}
          {!progress && (photos.length > limit || partial) && (
            <button
              className="fx-text-button"
              onClick={() => {
                if (partial && limit + 12 > photos.length) setExpanded(true);
                setLimit(value => value + 12);
              }}
            >
              Show more {active === "poster" ? "posters" : "stills"}
              <ArrowRight size={16} />
            </button>
          )}
        </>
      ) : (
        <Empty title="No images available yet">
          Photos and alternative poster artwork will appear here when available.
        </Empty>
      )}
      {current && (
        <Sheet
          presentation="lightbox"
          title={film.title}
          description={`${active === "poster" ? "Poster" : "Still"} ${selected + 1}${partial ? '' : ' of ' + photos.length}`}
          onClose={() => select(null)}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              move(event.key === "ArrowRight" ? 1 : -1);
            }
          }}
        >
          <div
            className="fx-photo-viewer"
          >
            <Photo key={current.id} photo={current} title={film.title} large />
          </div>
          {progress}
          <div className="fx-photo-navigation">
            <button
              className="fx-lightbox-button"
              onClick={() => move(-1)}
              disabled={!partial && photos.length < 2}
            >
              <ArrowLeft size={18} aria-hidden="true" />
              Previous
            </button>
            <p aria-live="polite" aria-atomic="true">
              {selected + 1}{!partial && ' / ' + photos.length}
            </p>
            <button
              className="fx-lightbox-button"
              onClick={() => move(1)}
              disabled={!partial && photos.length < 2}
            >
              Next
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
