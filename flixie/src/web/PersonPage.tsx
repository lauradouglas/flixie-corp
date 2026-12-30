import {useFilmScores} from './filmScores';
import PersonFavourite from './PersonFavourite';
import type { PageActions } from './pages';
import { usePublicPageMetadata } from './publicPageMetadata';
import Footer from "../components/Footer";
import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Users } from "lucide-react";
import { useSession, SessionContext } from "./auth";
import { Empty, ErrorState, FilmCard, Link, Loading, Poster, Sheet } from "./components";
import PublicBrowseHeader from './PublicBrowseHeader';
import { useLoad } from "./hooks";
import { useCatalogueVisit } from "./useCatalogueVisit";
import { useCataloguePageView } from "./useCataloguePageView";
import { film, imageUrl, type MediaKind } from "./models";
import { personPath, titlePath } from "./routing";
import { InitialPerson } from "./personContext";
import { useCatalogSnapshot } from './useCatalogSnapshot';
import {catalogPerson} from '../peopleCatalog';
import { creditHasRole, displayPersonDate, personBiographyPreview, selectTalentCredits, type CreditRole, type CreditSort, type Talent, type TalentCredit, type TalentCredits } from "./personDetails";
import type { PersonSnapshot } from "../peopleCatalog";
import DownloadPrompt from "./DownloadPrompt";
import "./person-page.css";

export function PersonImage({ path, alt, large = false }: { path: string; alt: string; large?: boolean }) {
  const [failed, setFailed] = useState(false), [loaded, setLoaded] = useState(false);
  const src = imageUrl(path, large ? "original" : "w500");
  return src && !failed ? <>
    {large && !loaded && <p className="fx-photo-loading" role="status">Loading image…</p>}
    <img src={src} alt={alt} data-loading={!loaded} decoding="async" loading={large ? "eager" : "lazy"} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
  </> : <div className="fx-person-no-photo" role="img" aria-label={`Photo unavailable for ${alt}`}><Users aria-hidden="true" /><span>Photo unavailable</span></div>;
}
function Biography({ person }: { person: Talent }) {
  const [expanded, setExpanded] = useState(false);
  const preview = personBiographyPreview(person.biography);
  const compactPreview = personBiographyPreview(person.biography, 220);
  const canExpand = compactPreview !== person.biography;
  const bodyId = `fx-person-biography-${person.id}`;
  return <div className="fx-person-biography">
    <h2>Biography</h2>
    {person.biography ? <>
      <p id={bodyId} className={canExpand && !expanded ? 'fx-person-bio-preview' : undefined}>{expanded ? person.biography : <>{compactPreview}<span className="fx-person-bio-detail">{preview.slice(compactPreview.length)}</span><span hidden>{person.biography.slice(preview.length)}</span></>}</p>
      {canExpand && <button type="button" className="fx-text-button fx-person-bio-toggle" data-mobile-only={!expanded && preview === person.biography} aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(value => !value)}>{expanded ? 'Read less' : 'Read full biography'}</button>}
    </> : <p className="fx-muted">A biography is not available yet.</p>}
  </div>;
}
function PersonSectionLinks({ hasPhotos, hasKnownFor }: { hasPhotos: boolean; hasKnownFor: boolean }) {
  const [active, setActive] = useState(hasKnownFor ? '#person-known-for' : '#person-credits');
  useEffect(() => {
    const update = () => {
      const hash = window.location.hash;
      if (hasPhotos && hash === '#person-photos') setActive(hash);
      else if (hasKnownFor && hash !== '#person-credits') setActive('#person-known-for');
      else setActive('#person-credits');
    };
    update();
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [hasPhotos, hasKnownFor]);
  return <nav className="fx-title-section-links fx-person-section-links" aria-label="On this person">
    {hasKnownFor && <a href="#person-known-for" aria-current={active === '#person-known-for' ? 'location' : undefined}
      onClick={() => setActive('#person-known-for')}>Known for</a>}
    <a href="#person-credits" aria-current={active === '#person-credits' ? 'location' : undefined} onClick={() => setActive('#person-credits')}>Filmography</a>
    {hasPhotos && <a href="#person-photos" aria-current={active === '#person-photos' ? 'location' : undefined} onClick={() => setActive('#person-photos')}>Photos</a>}
  </nav>;
}
function creditRoles(credit: TalentCredit) {
  return [...new Set([...credit.roles, ...credit.jobs.map(job => job.job)])].join(" · ");
}
function CreditCard({ credit }: { credit: TalentCredit }) {
  const roles = creditRoles(credit);
  return <Link to={titlePath(credit.id, credit.kind)} className="fx-person-credit">
    <Poster film={credit} />
    <strong>{credit.title}</strong>
    <span>{credit.kind === "movie" ? "Film" : "TV"}{credit.releaseDate ? ` · ${credit.releaseDate.slice(0, 4)}` : " · Date unavailable"}</span>
    {roles && <small>{roles}</small>}
  </Link>;
}
function KnownFor({ credits, memberActions, watched=false }: { watched?:boolean; credits: TalentCredit[]; memberActions?: PageActions }) {
  const id=watched?'person-watched':'person-known-for';return <section id={id} className="fx-person-section" aria-labelledby={id+'-heading'}>
    <div className="fx-section-head"><h2 id={id+'-heading'}>{watched?'You’ve watched them in':'Known for'}</h2></div>
    <div className="fx-person-known-grid">
      {credits.map(credit => {
        const key = `${credit.kind}:${credit.id}`;
        if (!memberActions) return <CreditCard key={key} credit={credit} />;
        const item = film(credit, credit.kind);
        const roles = creditRoles(credit);
        return <FilmCard key={key} film={item} saved={memberActions.saved(item)} onSave={memberActions.save} busy={memberActions.busyIds.has(key)}>
          {roles && <small className="fx-muted">{roles}</small>}
        </FilmCard>;
      })}
    </div>
  </section>;
}
async function watchedCredits(api: import('./api').FlixieApi, user: import('./models').Account, signal: AbortSignal) {
  const keys = new Set<string>();
  for (const kind of ['movie','show'] as const) {
    let cursor: string | undefined;
    const cursors = new Set<string>();
    do {
      const page = await api.watchedLibrary(user.externalId, user.id, {kind, query:'',sort:'dateDesc'}, signal, cursor);
      for (const {film} of page.items) keys.add(film.kind+':'+film.id);
      cursor = page.nextCursor ?? undefined;
      if (cursor && cursors.has(cursor)) throw Error('Could not load watched credits.');
      if (cursor) cursors.add(cursor);
    } while (cursor);
  }
  return keys;
}
function CreditHighlights({credits,actions}:{credits:TalentCredit[],actions?:PageActions}){
 const session=useContext(SessionContext),user=actions?session?.user:null,scores=useFilmScores();
 const seen=useLoad('seen-credits:'+user?.id+':'+!!credits.length,async signal=>user&&credits.length?watchedCredits(session.api,user,signal):null);
 const watched=credits.filter(c=>seen.data?.has(c.kind+':'+c.id));
 const top=credits.filter(c=>c.rating>0&&scores.visible(c)).sort((a,b)=>b.rating-a.rating)[0];
 return <>{!!watched.length&&<KnownFor credits={watched.slice(0,6)} memberActions={actions} watched/>}
 {seen.error&&<button className="fx-text-button" onClick={seen.retry}>Retry watched credits</button>}
 {top&&!scores.enabled&&<p className="fx-muted">Highest rated · <Link to={titlePath(top.id,top.kind)}>{top.title}</Link> · {top.rating.toFixed(1)}/10</p>}</>
}
function Filmography({ credits, personal }: { credits: TalentCredits; personal?: boolean }) {
  const session=useContext(SessionContext),user=personal?session?.user:null;
  const [filter,choose]=useState('all');
  const mine=useLoad((user?.id??'guest')+':'+filter,async signal=>{
    if(!user||filter==='all')return null;
    const {api}=session;
    if (filter==='watched') return watchedCredits(api,user,signal);
    const titles=
      filter==='watchlist'?await api.watchlist(user.id,signal):await api.userProfile('me',signal).then(p=>[...p.movies,...p.shows]);
    return new Set(titles.map(f=>f.kind+':'+f.id))
  });
  const [role, setRole] = useState<CreditRole>("all"), [media, setMedia] = useState<"all" | MediaKind>("all");
  const [sort, setSort] = useState<CreditSort>("newest"), [query, setQuery] = useState(""), [year, setYear] = useState("");
  const [limit, setLimit] = useState(24);
  const roles = [["all", "All roles"], ["acting", "Acting"], ["directing", "Directing"], ["writing", "Writing"], ["production", "Production"]] as const;
  const { counts, years } = useMemo(() => {
    const counts: Record<CreditRole, number> = {all: 0, acting: 0, directing: 0, writing: 0, production: 0};
    const years = new Set<string>();
    for (const credit of credits.all) {
      if (credit.releaseDate) years.add(credit.releaseDate.slice(0, 4));
      for (const [key] of roles) if (creditHasRole(credit, key)) counts[key]++;
    }
    return { counts, years: [...years].sort().reverse() };
  }, [credits.all]);
  const selected = useMemo(() => selectTalentCredits(credits.all, {role, media, sort, query, year}).filter(f=>!user||filter==='all'||mine.data?.has(f.kind+':'+f.id)),
    [credits.all, role, media, sort, query, year, user, filter, mine.data]);
  function reset() { choose('all');setRole("all"); setMedia("all"); setQuery(""); setYear(""); setLimit(24); }
  return <section className="fx-person-section" id="person-credits" aria-labelledby="person-credits-heading">
    <div className="fx-section-head"><h2 id="person-credits-heading">Filmography</h2><span className="fx-muted">{credits.all.length} titles</span></div>
    <div className="fx-person-role-filters" aria-label="Credit role">
      {roles.filter(([key]) => key === "all" || counts[key] > 0).map(([key, label]) =>
        <button key={key} type="button" aria-pressed={role === key} onClick={() => { setRole(key); setLimit(24); }}>{label}<span>{counts[key]}</span></button>)}
    </div>
    <div className="fx-person-credit-filters" data-personal={user ? 'true' : undefined}>
      {user&&<label>Your library<select value={filter} onChange={e=>{choose(e.target.value);setLimit(24)}}><option value="all">All titles</option><option value="watched">Watched</option><option value="watchlist">Watchlist</option><option value="favourites">Favourites</option></select></label>}
      <label>Search credits<input type="search" value={query} onChange={e => { setQuery(e.target.value); setLimit(24); }} placeholder="Title, character or job" /></label>
      <label>Type<select value={media} onChange={e => { setMedia(e.target.value as "all" | MediaKind); setLimit(24); }}><option value="all">Films &amp; TV</option><option value="movie">Films</option><option value="show">TV</option></select></label>
      <label>Year<select value={year} onChange={e => { setYear(e.target.value); setLimit(24); }}><option value="">All years</option>{years.map(y => <option key={y}>{y}</option>)}</select></label>
      <label>Sort<select value={sort} onChange={e => { setSort(e.target.value as CreditSort); setLimit(24); }}><option value="newest">Newest released</option><option value="oldest">Oldest first</option><option value="popular">Most popular</option><option value="rating">Highest rated</option></select></label>
    </div>
    <p className="fx-person-result-count" role="status">{selected.length} {selected.length === 1 ? "title" : "titles"}{selected.length > limit ? ` · showing ${limit}` : ""}</p>
    {user&&filter!=='all'&&mine.loading?<p role="status">Checking your library…</p>:mine.error?<ErrorState message={mine.error} retry={mine.retry}/>:selected.length ? <div className="fx-person-credit-grid">{selected.slice(0, limit).map(c => <CreditCard credit={c} key={`${c.kind}:${c.id}`} />)}</div> :
      <Empty title={credits.all.length ? "No matching credits" : "No credits available yet"}>{credits.all.length ? <>Try another role, title or year. <button className="fx-text-button" onClick={reset}>Clear filters</button></> : "Film and TV work will appear here when available."}</Empty>}
    {selected.length > limit && <button className="fx-button fx-person-more" onClick={() => setLimit(n => n + 24)}>Show more credits<ArrowRight size={17} aria-hidden="true" /></button>}
  </section>;
}
function Photos({ person }: { person: Talent }) {
  const [selected, setSelected] = useState<number | null>(null), [limit, setLimit] = useState(8);
  const current = selected === null ? null : person.photos[selected];
  function move(direction: number) { setSelected(index => index === null ? null : (index + direction + person.photos.length) % person.photos.length); }
  if (!person.photos.length) return null;
  return <section className="fx-person-section" id="person-photos" aria-labelledby="person-photos-heading">
    <div className="fx-section-head"><h2 id="person-photos-heading">Photos</h2><span className="fx-muted">{person.photos.length} images</span></div>
    <div className="fx-person-photo-rail">{person.photos.slice(0, limit).map((photo, index) => <button type="button" key={photo.id} onClick={() => setSelected(index)} aria-label={`Enlarge ${person.name} photo ${index + 1}`}><PersonImage key={photo.path} path={photo.path} alt={`${person.name} photo ${index + 1}`} /></button>)}</div>
    {person.photos.length > limit && <button className="fx-text-button" onClick={() => setLimit(n => n + 16)}>Show more photos<ArrowRight size={16} aria-hidden="true" /></button>}
    {current && <Sheet presentation="lightbox" title={person.name} description={`Photo ${selected! + 1} of ${person.photos.length}`} onClose={() => setSelected(null)} onKeyDown={e => { if (["ArrowLeft", "ArrowRight"].includes(e.key)) { e.preventDefault(); move(e.key === "ArrowRight" ? 1 : -1); } }}>
      <div className="fx-photo-viewer"><PersonImage key={current.path} path={current.path} alt={`${person.name} photo ${selected! + 1}`} large /></div>
      <div className="fx-photo-navigation"><button className="fx-lightbox-button" onClick={() => move(-1)} disabled={person.photos.length < 2}><ArrowLeft size={18} aria-hidden="true" />Previous</button><p aria-live="polite" aria-atomic="true">{selected! + 1} / {person.photos.length}</p><button className="fx-lightbox-button" onClick={() => move(1)} disabled={person.photos.length < 2}>Next<ArrowRight size={18} aria-hidden="true" /></button></div>
    </Sheet>}
  </section>;
}
export function PersonContent({ person, credits, creditState, favouriteAction, favouriteFeedback, memberActions }: { memberActions?: PageActions; favouriteAction?: ReactNode; favouriteFeedback?: ReactNode; person: Talent; credits?: TalentCredits; creditState?: { loading: boolean; error: string; retry: () => void } }) {
  const highlights = credits?.knownFor.length
    ? <KnownFor credits={credits.knownFor} memberActions={memberActions} />
    : null;
  return <>
    <nav className="fx-breadcrumb" aria-label="Breadcrumb"><a href="/films">Films &amp; TV</a><ArrowRight size={13} aria-hidden="true" /><span>{person.name}</span></nav>
    <div className="fx-person-overview">
      <section className="fx-person-hero">
        <div className="fx-person-portrait"><PersonImage key={person.portrait} path={person.portrait} alt={person.name} /></div>
        <div className="fx-person-summary"><div className="fx-person-heading"><div><h1>{person.name}</h1>{person.department && <p className="fx-person-department">{person.department}</p>}</div>{favouriteAction}</div></div>
        <div className="fx-person-details">
          <dl className="fx-person-facts">
            {person.birthDate && <div><dt>Born</dt><dd>{displayPersonDate(person.birthDate)}</dd></div>}
            {person.deathDate && <div><dt>Died</dt><dd>{displayPersonDate(person.deathDate)}</dd></div>}
            {person.birthplace && <div><dt>Birthplace</dt><dd>{person.birthplace}</dd></div>}
          </dl>
          {person.imdbId && <a className="fx-text-button" href={`https://www.imdb.com/name/${person.imdbId}/`} target="_blank" rel="noopener noreferrer">IMDb<ExternalLink size={14} aria-hidden="true" /></a>}
          {favouriteFeedback}
        </div>
        <Biography person={person} />
      </section>
      <PersonSectionLinks hasPhotos={person.photos.length > 0} hasKnownFor={!!highlights} />
      {highlights}
    </div>
    {creditState?.loading ? <div id="person-credits"><Loading layout="collection" label="Loading credits…" /></div> : creditState?.error ? <div id="person-credits"><ErrorState message={creditState.error} retry={creditState.retry} /></div> : credits ? <><CreditHighlights credits={credits.all} actions={memberActions}/><Filmography credits={credits} personal={!!memberActions} /></> : null}
    <Photos person={person} />
    {!memberActions && <DownloadPrompt />}
    <p className="fx-small fx-muted">Person information, photos and credits supplied by TMDB.</p>
  </>;
}
export function PublicPersonShell({ snapshot }: { snapshot: PersonSnapshot }) {
  return <><PublicBrowseHeader returnTo={`/people/${snapshot.person.id}`}/><main className="fx-public-main"><div className="fx-person-page"><PersonContent person={snapshot.person} credits={snapshot.credits} /></div></main><Footer year={new Date().getFullYear()} compact /></>;
}
export default function PersonPage({ id, actions, revision = 0 }: { id: number; actions?: PageActions; revision?: number }) {
  const { api, user } = useSession();
  const detail = useLoad(`person:${id}`, signal => api.person(id, signal));
  useCatalogueVisit("person", id, detail.data?.id === id && detail.data.cataloguePreview === true);
  const credits = useLoad(`person-credits:${id}`, signal => api.personCredits(id, signal));
  const supplied = useContext(InitialPerson);
  const saved = useCatalogSnapshot(personPath(id), !detail.data || !credits.data);
  const initial = supplied?.person.id===id ? supplied : saved?.person ?? catalogPerson(id);
  const person = detail.data ?? initial?.person;
  useCataloguePageView(personPath(id), person?.id === id ? person.name : undefined, detail.loading);
  usePublicPageMetadata(`/people/${id}`, person ? `${person.name} | Flixie` : undefined,
    person ? `Explore ${person.name}'s biography, photos and film and TV credits on Flixie. ${person.biography}`.slice(0,157).trim() : undefined);
  if (!person) return detail.error ? <ErrorState message={detail.error} retry={detail.retry} /> : <Loading layout="person" label="Loading person…" />;
  const content = (action?: ReactNode, feedback?: ReactNode) => <PersonContent key={id} memberActions={user ? actions : undefined} person={person} favouriteAction={action} favouriteFeedback={feedback} credits={credits.data ?? initial?.credits} creditState={{...credits,loading:credits.loading && !initial?.credits}} />;
  return <div className="fx-person-page">{actions ? <PersonFavourite key={`${id}:${user?.externalId}:${user?.id}`} person={person} actions={actions} revision={revision}>{({action,feedback}) => content(action,feedback)}</PersonFavourite> : content()}{detail.error&&<ErrorState message="The latest person details could not be loaded. Showing saved public details." retry={detail.retry}/>}</div>;
}
