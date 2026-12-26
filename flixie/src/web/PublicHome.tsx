import {useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,BookmarkCheck,BookmarkPlus,ChevronDown,ChevronRight,Clapperboard,Flame,Globe,Smile} from 'lucide-react';
import Footer from '../components/Footer';
import {useMobileTask} from './useMobileTask';
import WebsiteAnalyticsChoice, {AnalyticsPlacement, AnalyticsSpace} from '../components/WebsiteAnalyticsChoice';
import {useSession} from './auth';
import {Link,Poster,Loading} from './components';
import {useLoad} from './hooks';
import {useBrowseCountry} from './browseCountry';
import {discoveryCountries,discoveryCountry,discoverySnapshot,discoveryYear,stableDiscoverySelection} from './publicDiscovery';
import MobileHomeSearch from './MobileHomeSearch';
import PublicBrowseHeader from './PublicBrowseHeader';
import type {Film} from './models';
import type {PageActions} from './pages';
import {pickPath} from '../editorial/flixiePicks';
import {usePublishedPicks} from '../editorial/publishedPicks';
import {PickCover, PicksHomeCarousel, PicksHomeSection} from '../editorial/PicksPage';
import {titlePath} from './routing';
import {signupJourney,saveSignupHref} from './signupJourney';
import {examples as exampleWatchlist} from '../catalogData';

type Feed={data?:Film[];loading:boolean;error:string;retry:()=>void};
const pickHref=(mood='tonight',member=false)=>member?'/app?pick='+mood:'/app/sign-in?next='+encodeURIComponent('/app?pick='+mood);
const snapshotDate=(value:string)=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const browseSnapshotDate=snapshotDate(discoverySnapshot.updatedAt),showsSnapshotDate=snapshotDate(discoverySnapshot.showsUpdatedAt);

function DiscoveryCard({film,onSave,memberActions}:{film:Film;onSave?:(film:Film)=>void; memberActions?:PageActions}) {
  const saved = memberActions?.saved(film) ?? false;
  const Icon = saved ? BookmarkCheck : BookmarkPlus;
  const year = discoveryYear(film.releaseDate);
  return <article className="fx-discovery-film"><div className="fx-discovery-art">
    <Link to={titlePath(film.id,film.kind)} aria-label={`View ${film.title}`}><Poster film={film}/></Link>
    {onSave?<button type="button" className="fx-discovery-save"
      aria-label={saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`}
      disabled={memberActions?.busyIds.has(`${film.kind}:${film.id}`)}
      aria-pressed={memberActions ? saved : undefined} onClick={()=>memberActions ? void memberActions.save(film,!saved) : onSave(film)}>
      <Icon size={18} aria-hidden="true"/>
    </button>:
      <a href={saveSignupHref(film,titlePath(film.id,film.kind))} className="fx-discovery-save" aria-label={`Sign in to save ${film.title}`}><BookmarkPlus size={18} aria-hidden="true"/></a>}
    </div><h3><Link to={titlePath(film.id,film.kind)}>{film.title}</Link></h3>
    <p>{year}<span>{year && ' · '}{film.kind==='movie'?'Film':'TV'}</span></p>
  </article>;
}
function RefreshNote({feed,label,showSaved=true,savedDate=browseSnapshotDate}:{feed?:Feed;label:string;showSaved?:boolean;savedDate?:string}) {
  return feed?.error?<div className="fx-discovery-refresh" role="status"><span>{label} could not be {showSaved?`refreshed. Showing saved selections from ${savedDate}.`:"loaded."}</span><button type="button" className="fx-text-button" onClick={feed.retry}>Try again</button></div>:null;
}
function ExploreGuide() {
  const {items} = usePublishedPicks({limit: 1});
  const [lead] = items;
  if (!lead) return null;
  return <>
    <a href={pickPath(lead)} className="fx-explore-guide">
      <div><h2>{lead.title}</h2><p>{lead.deck}</p>
        <span className="fx-button">Read the guide <ArrowRight size={17}/></span>
      </div>
      <PickCover pick={lead}/>
    </a>
  </>;
}

export function PublicHomeContent({snapshotOnly=false,movies=discoverySnapshot.movies,shows=discoverySnapshot.shows,movieFeed,showFeed,cinema,region='GB',countryHint='',countryUnavailable=false,member=false,onRegion,onSave,memberActions}: {
  snapshotOnly?:boolean;movies?:Film[];shows?:Film[];movieFeed?:Feed;showFeed?:Feed;cinema?:Feed;region?:string;countryHint?:string;countryUnavailable?:boolean;member?:boolean;memberActions?:PageActions;onRegion?:(region:string)=>void;onSave?:(film:Film)=>void;
}) {
  const [expanded,setExpanded]=useState(false),[allFilms,setAllFilms]=useState(false),[allShows,setAllShows]=useState(false);
  useEffect(()=>setExpanded(false),[region]);
  const countryName=discoveryCountries.find(([id])=>id===region)?.[1]??'United Kingdom';
  const countryControl = <>
    <label className="fx-discovery-country">
      <Globe size={18} aria-hidden="true"/><span>Country</span>
      {!member && <span className="fx-home-mobile" aria-hidden="true">{countryName} <ChevronDown size={16}/></span>}
      <select aria-label="Browsing country" value={region} onChange={e=>onRegion?.(e.target.value)}>
        {discoveryCountries.map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <p className="fx-discovery-note fx-discovery-country-status" data-unavailable={countryUnavailable} role="status">{countryHint||"Choose a country for local films and cinema listings."}</p>
  </>;
  const joinProps = {to:'/app/join?next=%2Fapp%2Fwatchlist', onNavigate:()=>signupJourney().entry('home')};
  return <>
    {member ? <>
      <div className="fx-explore-header">
        <h1>Explore</h1>
        <div>{countryControl}</div>
      </div>
      <nav className="fx-explore-links" aria-label="Explore Flixie">
        <a href="#public-films">Films</a><a href="#public-shows">TV shows</a>
        <a href="#public-cinema">In cinemas</a><a href="/picks">Flixie Picks</a>
      </nav>
      <ExploreGuide/>
    </> : <>
    <nav className="fx-discovery-nav" aria-label="Explore Flixie"><a href="/" aria-current="page">Home</a><a href="#public-films">Films</a><a href="#public-shows">TV shows</a><a href="#public-cinema">In cinemas</a><a href="/picks">Flixie Picks</a><span/><a href="/features">Features</a><a href="/about">About Flixie</a></nav>
    <div className="fx-discovery-intro"><div className="fx-discovery-promise">
      <MobileHomeSearch/>
      <h1>Save the films you mean to watch.</h1><p>Keep your watchlist close, log what you’ve watched and find your next film through friends.</p>
      <div className="fx-discovery-join"><Link {...joinProps} className="fx-button fx-primary">Start my watchlist <ArrowRight size={18} aria-hidden="true"/></Link><a href="#public-films" className="fx-text-button">Explore films first</a></div>
      {countryControl}
    </div><aside className="fx-example-watchlist" aria-label="Example watchlist"><span className="fx-small fx-muted">A watchlist for your next film night</span><div>{exampleWatchlist.map(film=><Link key={film.id} to={titlePath(film.id,film.kind)}><Poster film={film}/><strong>{film.title}</strong></Link>)}</div><p>Save it now. Find it when you’re choosing.</p><span className="fx-small fx-muted">Example watchlist</span></aside></div>
    <AnalyticsSpace/>
    <aside className="fx-discovery-benefit"><img src="/web/pip-hoodie.png" alt="" width={44} height={58}/><div><strong>Useful on your own. Better with your people.</strong><p>Start with your films and shows. Add friends to see what they recommend.</p></div></aside>
    </>}
    <section id="public-films" className="fx-discovery-section" aria-labelledby="public-films-heading"><div className="fx-discovery-heading"><h2 id="public-films-heading">Popular films</h2>
      {movies.length>(member?6:3) && <button type="button" className={movies.length>6?'fx-text-button':'fx-text-button fx-home-mobile'}
        aria-expanded={allFilms} onClick={()=>setAllFilms(value=>!value)}>
        <span className="fx-home-wide">{allFilms?'Show fewer films':'Explore films'} <ArrowRight size={17} aria-hidden="true"/></span>
        {!member && <span className="fx-home-mobile">{allFilms?'See fewer':'See all'} <ChevronRight size={16} aria-hidden="true"/></span>}
      </button>}
    </div>
      <p className="fx-discovery-note fx-discovery-region">Popular films for {countryName}</p><RefreshNote feed={movieFeed} label={`Popular films for ${countryName}`} showSaved={region===discoverySnapshot.region}/>
      {movies.length?<div className="fx-discovery-grid" data-expanded={allFilms}>{movies.slice(0,allFilms?12:6).map(f=><DiscoveryCard key={f.id} film={f} onSave={onSave} memberActions={memberActions}/>)}</div>:movieFeed?.loading?<Loading layout="discovery" label={`Loading popular films for ${countryName}…`}/>:!movieFeed?.error&&<p>No films are available right now.</p>}
    </section>
    {!member && <aside className="fx-home-mobile fx-home-join">
      <div><h2>Start a watchlist</h2>
        <p>Keep your picks together on your phone and the web.</p>
        <Link {...joinProps} className="fx-text-button">Join free <ArrowRight size={16} aria-hidden="true"/></Link>
      </div>
      <img src="/web/pip-hoodie.png" alt="" width={64} height={84} loading="lazy"/>
    </aside>}
    {!member && (snapshotOnly ? <PicksHomeCarousel/> : <PicksHomeSection/>)}
    <section id="public-cinema" className="fx-discovery-section" aria-labelledby="public-cinema-heading"><div className="fx-discovery-heading"><h2 id="public-cinema-heading">In cinemas</h2><span className="fx-discovery-note">{countryName}</span></div>
      {!cinema||cinema.loading?<Loading layout="cinema" label={`Checking cinema releases for ${countryName}…`}/>:cinema.error?<div className="fx-discovery-refresh" role="status"><span>Cinema releases could not be checked for {countryName}.</span><button type="button" className="fx-button" onClick={cinema.retry}>Try again</button></div>:!cinema.data?.length?<p className="fx-discovery-note">No current cinema releases are listed for {countryName}. Try another country.</p>:<>
        <div className="fx-discovery-cinema-list">{cinema.data.slice(0,expanded?12:3).map(f=><Link key={f.id} to={titlePath(f.id)} className="fx-discovery-cinema-card"><Poster film={f}/><span className="fx-discovery-cinema-copy"><strong>{f.title}</strong><span>{[discoveryYear(f.releaseDate),countryName].filter(Boolean).join(' · ')}</span><span className="fx-discovery-view">View film <ArrowUpRight size={16} aria-hidden="true"/></span></span></Link>)}</div>
        {cinema.data.length>3&&<button type="button" className="fx-text-button fx-discovery-more" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?'Show fewer films':`See all ${cinema.data.length} cinema releases`} <ArrowRight size={17} aria-hidden="true"/></button>}
      </>}
      <p className="fx-discovery-note">Country listings from TMDB. Check local cinema showtimes.</p>
    </section>
    <section id="public-shows" className="fx-discovery-section" aria-labelledby="public-shows-heading"><div className="fx-discovery-heading"><h2 id="public-shows-heading">Popular TV this week</h2>{shows.length>4&&<button type="button" className="fx-text-button" aria-expanded={allShows} onClick={()=>setAllShows(value=>!value)}>{allShows?'Show fewer shows':'Explore TV'} <ArrowRight size={17} aria-hidden="true"/></button>}</div><p className="fx-discovery-note">Weekly trends from TMDB.</p><RefreshNote feed={showFeed} label="Weekly TV trends" savedDate={showsSnapshotDate}/>
      <div className="fx-discovery-tv-layout"><div className="fx-discovery-shows-slot">{!shows.length&&showFeed?.loading?<Loading layout="shows" label="Loading popular shows…"/>:<div className="fx-discovery-grid fx-discovery-shows">{shows.slice(0,allShows?12:4).map(f=><DiscoveryCard key={f.id} film={f} onSave={onSave} memberActions={memberActions}/>)}{!shows.length&&<p>No shows are available right now.</p>}</div>}</div>
        <aside className="fx-discovery-pick"><div className="fx-discovery-pick-header"><h3>Can’t choose?<br/>We can.</h3><img src="/web/pip-hoodie.png" alt="Pip, Flixie’s mascot" width={68} height={90} loading="lazy"/></div><p>A film for your mood, your time and your people.</p><div className="fx-discovery-moods"><Link to={pickHref('laugh',member)}><Smile size={18} aria-hidden="true"/>Make me laugh</Link><Link to={pickHref('hooked',member)}><Flame size={18} aria-hidden="true"/>Get hooked</Link></div><Link to={pickHref('tonight',member)} className="fx-text-button"><Clapperboard size={18} aria-hidden="true"/>Pick for us tonight <ArrowRight size={18} aria-hidden="true"/></Link></aside>
      </div>
    </section>
  </>;
}
export function PublicHomeShell() {
  const mobile = useMobileTask();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return <><PublicBrowseHeader returnTo="/"/><div className="fx-guest-layout"><main id="web-main" className="fx-main fx-discovery-main"><AnalyticsPlacement.Provider value={mobile ? setSlot : null}><PublicHomeContent snapshotOnly/></AnalyticsPlacement.Provider></main></div><Footer year={new Date().getFullYear()} compact/><WebsiteAnalyticsChoice inline={slot} page="home" authenticated="pending" /></>;
}
export default function PublicHomePage({actions}:{actions:PageActions}) {
  const {api,user}=useSession();
  const {country:region,source,ready,chooseCountry}=useBrowseCountry();
  const movieFeed=useLoad(`public-popular-movies:${region}:${ready}`,signal=>ready?api.discovery('movie',signal,region):Promise.resolve(undefined));
  const showFeed=useLoad('public-trending-shows',signal=>api.discovery('show',signal));
  const cinema=useLoad(`public-cinema:${region}:${ready}`,signal=>ready?api.cinemaDiscovery(region,signal):Promise.resolve(undefined));
  // Keep the same public GB cards through hydration/detection. Once a different
  // country is chosen, only that country's response may replace its placeholders.
  const movies=region===discoverySnapshot.region?stableDiscoverySelection(discoverySnapshot.movies,movieFeed.data,6):movieFeed.data??[];
  const hint=source==='loading'?'Choosing your country…':source==='account'?'Using your saved country.':source==='account-fallback'?'Your saved country is unavailable. Choose your country above.':source==='detected'?'Country estimated from your connection. You can change it.':source==='fallback'?'Country detection is unavailable. Choose your country above.':'';
  return <PublicHomeContent movies={movies} shows={showFeed.data??discoverySnapshot.shows} movieFeed={{...movieFeed,loading:!ready||movieFeed.loading}} showFeed={showFeed} cinema={{...cinema,loading:!ready||cinema.loading}} region={region} countryHint={hint} countryUnavailable={source==='fallback'||source==='account-fallback'} member={Boolean(user)} memberActions={user?actions:undefined} onRegion={chooseCountry} onSave={f=>void actions.save(f,true)}/>;
}
