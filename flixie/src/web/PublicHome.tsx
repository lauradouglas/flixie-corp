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
import {MobileTitleSearch} from './MobileHomeSearch';
import PublicBrowseHeader from './PublicBrowseHeader';
import type {Film} from './models';
import type {PageActions} from './pages';
import {pickPath} from '../editorial/flixiePicks';
import {usePublishedPicks} from '../editorial/publishedPicks';
import {PickCover, PicksHomeCarousel, PicksHomeSection} from '../editorial/PicksPage';
import {titlePath} from './routing';
import {usePhoneViewport} from './phoneViewport';
import {BrowseRow,CinemaRail,DesktopFeature,SharedCredits} from './DesktopBrowse';
import {PhoneFeature,PhoneRail,PhoneSearch} from './PhoneBrowse';
import {GuestSpotlight} from './PhoneSpotlight';
import {saveSignupHref} from './signupJourney';

type Feed={data?:Film[];loading:boolean;error:string;retry:()=>void};
const pickHref=(mood='tonight',member=false)=>member?'/app?pick='+mood:'/app/sign-in?next='+encodeURIComponent('/app?pick='+mood);
const snapshotDate=(value:string)=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const browseSnapshotDate=snapshotDate(discoverySnapshot.updatedAt),showsSnapshotDate=snapshotDate(discoverySnapshot.showsUpdatedAt);

function DiscoveryCard({film,onSave,memberActions}:{film:Film;onSave?:(film:Film)=>void;memberActions?:PageActions}) {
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

export function PublicHomeContent({snapshotOnly=false,movies=discoverySnapshot.movies,shows=discoverySnapshot.shows,movieFeed,showFeed,cinema,region='GB',countryHint='',countryUnavailable=false,member=false,onRegion,onSave,memberActions,guestActions}: {
  guestActions?:PageActions;snapshotOnly?:boolean;movies?:Film[];shows?:Film[];movieFeed?:Feed;showFeed?:Feed;cinema?:Feed;region?:string;countryHint?:string;countryUnavailable?:boolean;member?:boolean;memberActions?:PageActions;onRegion?:(region:string)=>void;onSave?:(film:Film)=>void;
}) {
  const [expanded,setExpanded]=useState(false),[allFilms,setAllFilms]=useState(false),[allShows,setAllShows]=useState(false);
  useEffect(()=>setExpanded(false),[region]);
  const countryControl = <><label className="fx-discovery-country"><Globe size={18} aria-hidden="true"/><span>Country</span><select aria-label="Browsing country" value={region} onChange={e=>onRegion?.(e.target.value)}>{discoveryCountries.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><p className="fx-discovery-note fx-discovery-country-status" data-unavailable={countryUnavailable} role="status">{countryHint||"Choose a country for local films and cinema listings."}</p></>;
  const phone=usePhoneViewport();
  const join = <aside className="fx-home-mobile fx-home-join"><div><h2>Start a watchlist</h2>
    <Link className="fx-text-button" to="/app/join?next=%2Fapp%2Fwatchlist">Join free <ArrowRight size={16} aria-hidden="true"/></Link>
  </div></aside>;
  const countryName=discoveryCountries.find(([id])=>id===region)?.[1]??'United Kingdom';
  if (phone && guestActions && !member) return <div className="fxp fxp-guest">
    <div className="fxp-greeting"><div><h1>Find your next watch</h1><p>Explore films and shows. Sign in to save your picks.</p></div><img src="/web/pip-hoodie.png" alt=""/></div>
    <div className="fx-home-mobile fxp-mobile-search"><MobileTitleSearch home/></div>
    <PhoneFeature heading="Popular now" films={movies} actions={guestActions}
      renderSlide={(film,index)=><GuestSpotlight film={film} index={index} actions={guestActions}/>}/>
    <RefreshNote feed={movieFeed} label="Popular films" showSaved={region===discoverySnapshot.region}/>
    {cinema?.loading?<Loading layout="cinema" label="Checking cinema releases…"/>:<PhoneRail films={cinema?.data??[]} heading="In cinemas"/>}
    {cinema?.error && <button className="fx-text-button" onClick={cinema.retry}>Retry cinema listings</button>}
    <div className="fxp-country">{countryControl}</div>
    <PhoneRail heading="Popular TV this week" films={shows}/>
    <RefreshNote feed={showFeed} label="TV shows" savedDate={showsSnapshotDate}/>
    {join}
    <PicksHomeSection/>
  </div>;
  const filmShelf = <section id="public-films" className="fx-discovery-section" aria-labelledby="public-films-heading"><div className="fx-discovery-heading"><h2 id="public-films-heading">Popular films</h2>{!snapshotOnly&&movies.length>6&&<button type="button" className="fx-text-button" aria-expanded={allFilms} onClick={()=>setAllFilms(value=>!value)}>{allFilms?'Show fewer films':'Explore films'} <ArrowRight size={17} aria-hidden="true"/></button>}</div>
      <p className="fx-discovery-note fx-discovery-region">Popular films for {countryName}</p><RefreshNote feed={movieFeed} label={`Popular films for ${countryName}`} showSaved={region===discoverySnapshot.region}/>
      {movies.length?<div className="fx-discovery-grid">{movies.slice(0,allFilms?12:6).map(f=><DiscoveryCard key={f.id} film={f} onSave={onSave} memberActions={memberActions}/>)}</div>:movieFeed?.loading?<Loading layout="discovery" label={`Loading popular films for ${countryName}…`}/>:!movieFeed?.error&&<p>No films are available right now.</p>}
    </section>;
  if (!member) return <div className="fxd fxd-guest">
    <div className="fxd-intro">
      <div className="fxp-greeting"><div><h1>Find your next watch</h1><p>Explore films and shows. Sign in to save your picks.</p></div>
        <img src="/images/pip-cosy-movie-night.png" alt=""/>
      </div>
      <PhoneSearch/>
      <div className="fx-home-mobile fxp-mobile-search"><MobileTitleSearch home/></div>
    </div>
    <div className="fxd-duo">
      <div>
        {movies.length?<DesktopFeature key={region} heading="Popular now" films={movies} actions={guestActions}/>:
          movieFeed?.loading?<Loading layout="cinema" label="Loading popular films…"/>:
          movieFeed?.error?<RefreshNote feed={movieFeed} label="Popular films" showSaved={false}/>:<p>No popular films available for {countryName}.</p>}
      </div>
      <aside className="fxd-aside">
        <section id="public-shows">
          <div className="fxd-heading"><h2>Popular TV this week</h2>{!snapshotOnly&&shows.length>2&&
            <button className="fx-text-button" aria-expanded={allShows} onClick={()=>setAllShows(!allShows)}>
              {allShows?'Show fewer shows':'See all'} <ArrowRight size={16}/>
            </button>}</div>
          {shows.slice(0,allShows?12:snapshotOnly?4:2).map(film=><BrowseRow key={film.id} film={film} actions={guestActions}/>)}
          {!shows.length&&showFeed?.loading&&<Loading layout="shows" label="Loading popular shows…"/>}
          {!shows.length&&!showFeed?.loading&&<p>No shows are available right now.</p>}
          <RefreshNote feed={showFeed} label="TV shows" savedDate={showsSnapshotDate}/>
        </section>
        <SharedCredits compact/>
      </aside>
    </div>
    {!cinema||cinema.loading?<div id="public-cinema"><Loading layout="cinema" label={`Checking cinema releases for ${countryName}…`}/></div>:
      cinema?.error?<button className="fx-text-button" onClick={cinema.retry}>Retry cinema listings for {countryName}</button>:
      cinema?.data?.length?<CinemaRail films={cinema.data}/>:<p>No current cinema releases are listed for {countryName}.</p>}
    {!snapshotOnly&&<div className="fxd-country">{countryControl}</div>}
    {filmShelf}
    {join}
    {snapshotOnly?<PicksHomeCarousel/>:<PicksHomeSection/>}
    <div className="fxd-moods"><div className="fx-discovery-moods">
      <Link to={pickHref('laugh')}><Smile size={18} aria-hidden="true"/>Make me laugh</Link>
      <Link to={pickHref('hooked')}><Flame size={18} aria-hidden="true"/>Get hooked</Link>
      </div><Link className="fx-text-button" to={pickHref()}><Clapperboard size={18} aria-hidden="true"/>Pick for us tonight</Link>
    </div>
  </div>;
  return <>
      <div className="fx-explore-header">
        <h1>Explore</h1>
        <div>{countryControl}</div>
      </div>
      <nav className="fx-explore-links" aria-label="Explore Flixie">
        <a href="#public-films">Films</a><a href="#public-shows">TV shows</a>
        <a href="#public-cinema">In cinemas</a><a href="/picks">Flixie Picks</a>
      </nav>
      <ExploreGuide/>
    {filmShelf}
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
  return <PublicHomeContent guestActions={actions} movies={movies} shows={showFeed.data??discoverySnapshot.shows} movieFeed={{...movieFeed,loading:!ready||movieFeed.loading}} showFeed={showFeed} cinema={{...cinema,loading:!ready||cinema.loading}} region={region} countryHint={hint} countryUnavailable={source==='fallback'||source==='account-fallback'} member={Boolean(user)} memberActions={user?actions:undefined} onRegion={chooseCountry} onSave={f=>void actions.save(f,true)}/>;
}
