import PlanInvitation from './PlanInvitation';
import './styles.css';
import './member-tools.css';
import {RatingPreferences} from './RatingPreferences';
import {lazy, Suspense} from 'react';
const MemberSettings=lazy(()=>import('./MemberSettings'));
const LibraryImport=lazy(()=>import('./LibraryImport'));
const CollectionsPage=lazy(()=>import('./CollectionsPage'));
import { StartupLoading } from "./Loading";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type CSSProperties } from "react";
import {
  House, Bookmark, ChevronDown, Compass, CalendarDays, Film as FilmIcon, ListChecks,
  Plus,
  LogOut,
  Search,
} from "lucide-react";
import { AuthProvider, useSession } from "./auth";
import AuthForm from "./AuthForm";
import { PendingSaveNotice, usePendingSave, useSaveLink, useSignupJourney } from "./SignupContinuation";
import { pendingFilm, signupEntry, signupJourney, signupOwner } from "./signupJourney";
import WatchPlanComposer from './WatchPlanComposer';
import WatchFilmSearch from './WatchFilmSearch';
import ShowRating from './ShowRating';
import AccountGate from "./AccountGate";
import Footer from "../components/Footer";
import {
  Avatar,
  ErrorState,
  Link,
  Sheet,
  Wordmark,
} from "./components";
import {
  Picker,
  TermsSheet,
  WatchLog,
  WatchOptions,
  type Action,
} from "./actions";
import {
  DiaryPage,
  FriendsPage,
  HomePage,
  PlansPage,
  SearchPage,
  TitlePage,
  WatchlistPage,
  type PageActions,
} from "./pages";
import { useLoad, errorMessage } from "./hooks";
import { useWatchlistLibrary } from "./useWatchlistLibrary";
import { createMemberCache, MemberCache } from "./useMemberFeed";
import { text, type Film } from "./models";
import { WatchPlanPreview } from './WatchPlans';
import { appRouteTitle, navigate, safeNext, titlePath, useRoute } from "./routing";
import { setPageTitle } from './publicPageMetadata';
import { InitialTitle, PublicTitleShell } from "./PublicTitleShell";
import PersonPage, { PublicPersonShell } from "./PersonPage";
import UserProfilePage from './UserProfilePage';
import { InitialPerson } from "./personContext";
import FirstSaveScreen from "./FirstSaveScreen";
import {mobileTaskQuery} from "./mobileTaskViewport";
import MobileAppPrompt from "./MobileAppPrompt";
import DownloadPrompt from "./DownloadPrompt";
import { renderHead } from "../seo";
import { pageFromPath } from "../site";
import { useInbox } from './useInbox';
import NotificationsPage, { NotificationBell, NotificationPanel } from './Notifications';
import {usePhoneViewport} from './phoneViewport';
import MobileNavigation, { desktopNavigation, activeNavigation } from "./MobileNavigation";
import PublicBrowseHeader from './PublicBrowseHeader';
import PublicHomePage,{PublicHomeShell} from './PublicHome';
import {useMobileTask} from './useMobileTask';
import WebsiteAnalyticsChoice, {AnalyticsPlacement, AnalyticsSpace} from '../components/WebsiteAnalyticsChoice';

export default function WebApp({publicHome=false}:{publicHome?:boolean}) {
  const initialTitle = useContext(InitialTitle);
  const initialPerson = useContext(InitialPerson);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Keep the server's public snapshot for first-time visitors. Routes without
  // a snapshot have no reason to offer guest navigation before auth resolves.
  const snapshot = publicHome ? <PublicHomeShell/> : initialPerson ?
    <PublicPersonShell snapshot={initialPerson}/> : initialTitle ?
    <PublicTitleShell title={initialTitle}/> : null;
  const opening = <div className="flixie-web" data-opening="">
    {snapshot ?? <main id="web-main">
      <StartupLoading/>
      <noscript><DownloadPrompt/></noscript>
    </main>}
  </div>;
  if (!mounted) return opening;
  return <AuthProvider fallback={opening}>
    <div className="flixie-web"><ConnectedApp/></div>
  </AuthProvider>;
}
export function ConnectedApp() {
  const session = useSession(),
    { user, identity, api } = session,
    route = useRoute();
  const [libraryRevision, setLibraryRevision] = useState(0),
    [historyRevision, setHistoryRevision] = useState(0),
    [friendsRevision, setFriendsRevision] = useState(0),
    [plansRevision, setPlansRevision] = useState(0),
    [action, setAction] = useState<Action | null>(null),
    [toast, setToast] = useState(""),
    [query, setQuery] = useState(""),
    [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [wideNotifications, setWideNotifications] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 641px)').matches);
  const [notificationOwner, setNotificationOwner] = useState<string | null>(null);
  const notificationPath = window.location.pathname + window.location.search;
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(min-width: 641px)');
    const update = () => setWideNotifications(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => { setNotificationOwner(null); }, [notificationPath, user?.id]);
  useEffect(() => {
    if (!wideNotifications && notificationOwner === user?.id) {
      setNotificationOwner(null);
      navigate('/app/notifications');
    }
  }, [wideNotifications, notificationOwner, user?.id]);
  const notificationsOpen = !!user && wideNotifications && (notificationOwner === user.id || route.page === 'notifications');
  const inbox = useInbox(notificationsOpen || route.page === 'notifications');
  function closeNotifications() {
    setNotificationOwner(null);
    if (route.page === 'notifications') navigate('/app', true);
  }
  const memberHeader = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(84);
  useLayoutEffect(() => {
    const header = memberHeader.current;
    if (!header || !user) return;
    const measure = () => { const height = header.getBoundingClientRect().height; if (height > 0) setHeaderHeight(height); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, [user?.id]);
  const searchField = useRef<HTMLInputElement>(null), searchToggle = useRef<HTMLButtonElement>(null);
  const currentOwner = useRef(user?.id);
  currentOwner.current = user?.id;
  const terms = useLoad(`terms:${user?.externalId}:${user?.id ?? "guest"}`, () =>
    user ? api.terms() : Promise.resolve({ accepted: true }),
  );
  const memberOwner = JSON.stringify([identity?.uid, user?.externalId, user?.id, user?.country]);
  const memberCache = useMemo(createMemberCache, [memberOwner]);
  const backToWatchlist = user && route.page === 'title' &&
    memberCache.watchlistPositions.get(window.history.state?.fxWatchlist)?.path === titlePath(route.id, route.kind)
    ? () => window.history.back() : undefined;
  const library = useWatchlistLibrary(user, memberOwner, libraryRevision,
    route.page === 'watchlist' && route.view !== 'watched', route.page === 'home' || (route.page === 'notifications' && wideNotifications));
  const [firstSave, setFirstSave] = useState<{owner: string; film: Film} | null>(null);
  const { pending, journey } = useSignupJourney();
  function welcomeAfterSave(film: Film, alreadySaved = false) {
    if (!user || !journey.takeFirstSaveWelcome(signupOwner(identity?.uid ?? user.externalId, user.id))) return false;
    if (alreadySaved || library.data?.length || film.kind !== 'movie' || !window.matchMedia?.(mobileTaskQuery).matches) return false;
    setFirstSave({owner:memberOwner, film});
    return true;
  }
  useEffect(() => { setFirstSave(null); }, [memberOwner]);
  const saveLink = useSaveLink(route.page);
  usePendingSave({...library, loading: library.loading || library.refreshing}, (film, alreadySaved) => {
    refreshLibrary();
    setAction(previous => previous?.type === 'login' ? null : previous);
    if (welcomeAfterSave(film, alreadySaved)) return;
    setToast(`${film.title} ${alreadySaved ? 'is already in' : 'saved to'} your Watchlist`);
  });
  useEffect(() => {
    // A guest's pending save belongs to the public title and must survive sign-in.
    setAction(previous=>previous?.type==='login'?previous:null);
    setBusyIds(new Set());
    setToast("");
    setQuery("");
  }, [identity?.uid]);
  useEffect(() => {
    // Navigation ends the previous route's preview or authentication dialog.
    setAction(previous => previous?.type === 'plan' || previous?.type === 'login' || previous?.type === 'choose-watch' ? null : previous);
  }, [JSON.stringify(route)]);
  // Resume only the open dialog, after both identity and profile are ready.
  // A cancelled login or a navigation must never open a stale diary entry.
  useEffect(() => {
    if (!user || route.page !== 'title' || route.kind !== 'movie') return;
    setAction(current => current?.type === 'login' && current.log?.id === route.id
      ? {type:'log', film:current.log} : current);
  }, [user?.id, identity?.uid, route]);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    if (user && saveLink.ready && ["sign-in", "join"].includes(route.page))
      navigate(
        signupJourney().getSnapshot().pending?.returnTo ?? safeNext(new URLSearchParams(window.location.search).get("next")),
        true,
      );
  }, [user, route.page, saveLink.ready]);
  useEffect(()=>{
    if(user&&window.location.pathname==='/')navigate(signupJourney().getSnapshot().pending?'/app/explore':'/app',true);
  },[user?.id]);
  useEffect(()=>{
    const intent=new URLSearchParams(window.location.search).get('pick');
    if(user&&route.page==='home'&&terms.data?.accepted&&['tonight','laugh','hooked'].includes(intent??'')){
      setAction({type:'picker',...(intent==='laugh'||intent==='hooked'?{mood:intent}:{})});
      navigate('/app',true);
    }
  },[user?.id,route.page,terms.data?.accepted]);
  useLayoutEffect(() => {
    // Apply route defaults before child pages publish their resolved public title.
    const template = document.createElement("template");
    template.innerHTML = renderHead(pageFromPath(window.location.pathname));
    document.head
      .querySelectorAll(
        'title,meta[name=description],meta[name=robots],meta[name=apple-itunes-app],meta[property^="og:"],meta[name^="twitter:"],link[rel=canonical],script[type="application/ld+json"]',
      )
      .forEach((node) => node.remove());
    document.head.append(template.content);
    if(route.page==='plans'){
      const robots=document.querySelector('meta[name="robots"]')??document.createElement('meta');
      robots.setAttribute('name','robots');robots.setAttribute('content','noindex, nofollow, noarchive');document.head.append(robots);
    }
    const appTitle = appRouteTitle(route);
    if (appTitle && window.location.pathname.startsWith('/app')) setPageTitle(appTitle);
  }, [JSON.stringify(route)]);
  useEffect(() => { setMobileSearchOpen(false); }, [JSON.stringify(route), identity?.uid]);
  useEffect(() => {
    if (!user) return;
    function focusSearch(event: KeyboardEvent) {
      if ((!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== 'k' || document.querySelector('[aria-modal="true"], dialog[open]')) return;
      event.preventDefault();
      if (memberHeader.current?.classList.contains('fxd-header')) {
        const focus = () => document.querySelector<HTMLInputElement>('.fxd-search .fxp-field input')?.focus();
        if (document.querySelector('.fxd-search')) focus();
        else { navigate('/app/search'); window.requestAnimationFrame(focus); }
        return;
      }
      if (!searchField.current?.offsetWidth) setMobileSearchOpen(true);
      else searchField.current.focus();
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, [user]);
  useEffect(() => { if (mobileSearchOpen) searchField.current?.focus(); }, [mobileSearchOpen]);
  async function signOut() {
    try { await session.signOut(); navigate('/app'); }
    catch(error) { setToast(errorMessage(error)); }
  }
  const refreshLibrary = () => setLibraryRevision(n => n + 1);
  const refreshPlans = () => setPlansRevision(n => n + 1);
  function episodeChanged(showId: number) {
    // A confirmed episode change makes the cached next-episode action unsafe.
    // Retain the show and let the next Home read supply the new action.
    const previous = memberCache.shows.snapshot;
    if (previous?.data[0]?.showId === showId)
      memberCache.shows.snapshot = {...previous, data: [{...previous.data[0], next: null}]};
  }
  async function save(film: Film, enabled: boolean) {
    if (!user) {
      signupJourney().select(film, signupEntry(window.location.pathname), window.location.pathname==='/'?'/app/explore':window.location.pathname+window.location.search+window.location.hash);
      setAction({ type: "login", save: film });
      return;
    }
    const continuing = signupJourney().getSnapshot().pending;
    if (continuing?.phase==='saving' && continuing.film.id===film.id && continuing.film.kind===film.kind) return;
    const owner = user.id,
      key = `${film.kind}:${film.id}`;
    if (busyIds.has(key)) return;
    setBusyIds((previous) => new Set(previous).add(key));
    try {
      await api.save(owner, film, enabled);
      if (currentOwner.current !== owner) return;
      if (!enabled && library.data && !library.loading) {
        library.remove(film);
      } else {
        refreshLibrary();
      }
      if (enabled) {
        if (!actions.saved(film)) journey.recordSave(signupOwner(identity?.uid ?? user.externalId, owner), film);
        if (welcomeAfterSave(film)) return;
      }
      setToast(
        enabled ? "Saved to your watchlist" : "Removed from your watchlist",
      );
    } catch (error) {
      if (currentOwner.current === owner) setToast(errorMessage(error));
    } finally {
      if (currentOwner.current === owner)
        setBusyIds((previous) => {
          const next = new Set(previous);
          next.delete(key);
          return next;
        });
    }
  }
  const actions: PageActions = {
    refreshLibrary,
    open: next => {
      if (next.type === 'login' && next.log) {
        // Logging replaces an abandoned guest save, never an account's retry.
        if (pending?.phase === 'ready' && !pending.owner) journey.clear();
        journey.entry('movie_detail', 'log');
      }
      setAction(next);
    },
    save,
    saved: (film) =>
      (library.data ?? []).some(
        (item) => item.id === film.id && item.kind === film.kind,
      ),
    busyIds: pending?.phase==='saving' ? new Set([...busyIds, `${pending.film.kind}:${pending.film.id}`]) : busyIds,
    episodeChanged,
    toast: setToast,
  };
  const authPage = !user && (route.page === 'join' || route.page === 'sign-in');
  const publicDiscovery = route.page==='explore'||route.page==='home'&&!user&&!identity&&(!session.loading||window.location.pathname==='/');
  const guestTitle = !user && (route.page === 'title' || route.page === 'person');
  const continuation = authPage ? safeNext(new URLSearchParams(window.location.search).get('next')) : window.location.pathname + window.location.search;
  function search(event: FormEvent) {
    event.preventDefault();
    if (query.trim()) {
      navigate("/app/search?q=" + encodeURIComponent(query.trim()));
      setQuery("");
    }
  }
  function content() {
    if(route.page==='plans' && new URLSearchParams(window.location.search).get('invite')==='1')return <PlanInvitation/>;
    if(['join','sign-in'].includes(route.page)&&!saveLink.ready)
      return saveLink.error ? <ErrorState message={saveLink.error} retry={saveLink.retry}/> : <StartupLoading/>;
    if(route.page==='home'&&session.loading&&!user)return <StartupLoading/>;
    if(route.page==='explore'&&(!identity||user)||route.page==='home'&&!user&&!identity)return <PublicHomePage actions={actions}/>;
    if (route.page === "person") return <PersonPage key={route.id} id={route.id} actions={actions} />;
    if (route.page === "title")
      return (
        <TitlePage
          id={route.id}
          kind={route.kind}
          mobile={mobile}
          watchlist={library}
          backToWatchlist={backToWatchlist}
          actions={actions}
          revision={historyRevision}
        />
      );
    if (route.page === "search")
      return <MemberCache.Provider key={memberOwner} value={memberCache}><SearchPage query={route.query ?? ""} advanced={route.advanced} actions={actions} /></MemberCache.Provider>;
    return <AccountGate key={route.page} authDialogOpen={action?.type === "login"}
      initialJoin={route.page === "join"}
      onComplete={() => navigate(route.page === "sign-in" || route.page === "join"
        ? signupJourney().getSnapshot().pending?.returnTo ?? safeNext(new URLSearchParams(window.location.search).get("next")) : window.location.pathname, true)}>
      {user ? <MemberCache.Provider key={memberOwner} value={memberCache}>{memberContent()}</MemberCache.Provider> : null}
    </AccountGate>;
  }
  function chooseWatch() {
    setMobileSearchOpen(false);
    setAction({ type: "choose-watch" });
  }
  function memberContent() {
    switch (route.page) {
      case "settings": return <Suspense fallback={<p role="status">Loading settings…</p>}><MemberSettings /></Suspense>;
      case "import": return <Suspense fallback={<p role="status">Opening import…</p>}><LibraryImport onChanged={()=>{
        memberCache.watched.snapshot=undefined;
        memberCache.entries.snapshot=undefined;
        memberCache.diary.snapshot=undefined;
        memberCache.soon.snapshot=undefined;
        refreshLibrary();setHistoryRevision(n=>n+1);
      }} /></Suspense>;
      case "collections": return <Suspense fallback={<p role="status">Loading collections…</p>}><CollectionsPage actions={actions}/></Suspense>;
      case "watchlist":
        return <WatchlistPage key={new URLSearchParams(window.location.search).get('available')||'library'} library={library} actions={actions} revision={libraryRevision} historyRevision={historyRevision} showWatched={route.view === 'watched'} />;
      case "diary":
        return <DiaryPage onLog={chooseWatch} user={user} revision={historyRevision} onSaved={()=>setHistoryRevision(n=>n+1)}/>;
      case "friends":
        return <FriendsPage onPick={() => actions.open({type:"picker"})} user={user} revision={friendsRevision}
          onChanged={() => {
            memberCache.friends.snapshot = undefined;
            memberCache.activity.snapshot = undefined;
            memberCache.connections.snapshot = undefined;
            setFriendsRevision(n => n + 1);
          }}/>;
      case "profile":
        return <UserProfilePage key={`${user.id}:me:${window.location.search}`} revision={libraryRevision + historyRevision} onSaved={()=>setHistoryRevision(n=>n+1)}/>;
      case "user-profile":
        return <UserProfilePage key={`${user.id}:${route.id}`} id={route.id} revision={friendsRevision} onFriendsChanged={()=>setFriendsRevision(n=>n+1)}
          onPick={friendId => actions.open({type:'picker',friendId})}/>;
      case "notifications":
        if (!wideNotifications) return <NotificationsPage key={user.id} first={inbox}/>;
        // A direct inbox link on a wide screen opens over Home.
        break;
      case "plans":
        return (
          <PlansPage library={library.data} owner={user.id} revision={plansRevision} actions={actions} planId={route.page === "plans" ? route.planId : undefined} />
        );
    }
    return <HomePage user={user} library={library} actions={actions} revision={plansRevision} libraryRevision={libraryRevision}/>;
  }
  const mobile = useMobileTask();
  const signupFilm = action?.type === 'login'
    ? action.log ?? (mobile && route.page === 'title' && route.kind === 'movie' ? action.save : undefined)
    : undefined;
  const [analyticsSpace, setAnalyticsSpace] = useState<HTMLDivElement | null>(null);
  const activePage = activeNavigation(route, user?.id ?? '');
  const browseHeader = !usePhoneViewport() && (route.page==='home' || route.page==='watchlist' || (route.page==='search' && !route.advanced));
  const desktopPage = ['explore', 'title', 'person', 'search'].includes(route.page) ? 'explore' : activePage;
  const footer = <>
    <Footer year={new Date().getFullYear()} compact />
    <WebsiteAnalyticsChoice inline={analyticsSpace} page={route.page === 'title' || route.page === 'person' ? undefined : pageFromPath(window.location.pathname)}
      pathname={window.location.pathname}
      authenticated={session.loading ? 'pending' : Boolean(user || identity)} />
  </>;
  return (
    <RatingPreferences revision={historyRevision}>
      <a className="fx-skip" href="#web-main">
        Skip to content
      </a>
      {session.local && (
        <div className="fx-local-banner">
          LOCAL · Development accounts and database
        </div>
      )}
      {!user ? <PublicBrowseHeader returnTo={continuation} query={query} onQueryChange={setQuery} onSearch={search} authPage={authPage?route.page as 'join'|'sign-in':undefined}/> : <header ref={memberHeader} className={'fx-top fx-member-top'+(browseHeader?' fxd-header':'')} data-page={route.page} data-auth-page={authPage}>
        <Wordmark />
        <nav className="fx-main-links" aria-label="Main navigation">
          {desktopNavigation.map(({page, href, label}) => (
            <Link key={page} to={browseHeader&&page==='explore'?'/app/search':href} onFollow={page === 'watchlist' ? backToWatchlist : undefined} aria-current={desktopPage === page ? 'page' : undefined}>
              {browseHeader && (page==='home'?<House size={18}/>:page==='explore'?<Search size={18}/>:page==='watchlist'?<Bookmark size={18}/>:null)}
              {browseHeader&&page==='explore'?'Search':browseHeader&&page==='diary'?'Diary':label}
              {page === 'watchlist' && library.data && <span className="fx-count fx-visually-hidden">{new Intl.NumberFormat('en-GB').format(library.data.length)}</span>}
            </Link>
          ))}
        </nav>
        <form id="fx-header-search" className="fx-search" data-mobile-open={mobileSearchOpen} onSubmit={search} role="search" onKeyDown={event => { if(event.key === 'Escape') { setMobileSearchOpen(false); searchToggle.current?.focus(); } }}>
          <input
            ref={searchField}
            aria-label="Search films, shows and people"
            type="search"
            placeholder="Search films, shows and people"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" aria-label="Search">
            <Search size={16} />
          </button>
          <kbd aria-hidden="true">⌘ K</kbd>
        </form>
        <div className="fx-top-actions">
          {route.page==='home' && <Link to="/app/diary" className="fxp-header-link">Diary</Link>}
          {route.page==='watchlist' && <Link to="/app/search" className="fxp-header-link">+ Add title</Link>}
          {route.page==='search' && !route.advanced && <Link to="/app/search?advanced=1" className="fxp-header-link">Advanced</Link>}
          <Link to="/app/explore" className="fx-icon-button fx-mobile-explore" aria-label="Explore films and TV" aria-current={desktopPage === 'explore' ? 'page' : undefined}><Compass size={21}/></Link>
          {!authPage && <button ref={searchToggle} type="button" className="fx-icon-button fx-mobile-search-toggle" aria-label={mobileSearchOpen ? 'Close search' : 'Search films, shows and people'} aria-expanded={route.page==='home'||route.page==='watchlist'?undefined:mobileSearchOpen} aria-controls={route.page==='home'||route.page==='watchlist'?undefined:"fx-header-search"} onClick={() => route.page==='home'||route.page==='watchlist'?navigate('/app/search'):setMobileSearchOpen(open => !open)}><Search size={21} aria-hidden="true"/></button>}
          <button type="button" className="fx-button fx-header-log" aria-label="Log a watch" aria-haspopup="dialog"
            onClick={chooseWatch}>
            <Plus size={17} aria-hidden="true"/><span>Log a watch</span>
          </button>
          <NotificationBell key={user.id} first={inbox} current={route.page === "notifications"} expanded={notificationsOpen} onOpen={wideNotifications ? () => setNotificationOwner(user.id) : undefined}/>
          {browseHeader?<details key={route.page} className="fxd-profile"
            onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}}
            onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}}>
            <summary><Avatar person={user}/><span>{user.firstName||user.username}</span><ChevronDown size={16}/></summary>
            <div>
              <Link to="/app/profile">Your profile</Link>
              <Link to="/app/settings">Settings</Link>
              <Link to="/app/collections">Collections</Link>
              <Link to="/app/explore">Explore films and TV</Link>
              <Link to="/app/search" onNavigate={()=>{const el=memberHeader.current?.querySelector('details');if(el)el.open=false;}}>Log a watch</Link>
              <button onClick={()=>void signOut()}>Sign out</button>
            </div>
          </details>:<Link to="/app/profile" className="fx-header-profile" aria-label="Your profile" aria-current={activePage === "profile" ? "page" : undefined}><Avatar person={user}/></Link>}
        </div>
      </header>}
      <div className={user ? "fx-app-layout" : "fx-guest-layout"} style={{'--fx-header-height': `${headerHeight}px`} as CSSProperties}>
        <div className="fx-page-column">
        <main
          id="web-main"
          tabIndex={-1}
          className={guestTitle ? "fx-public-main" : `fx-main${publicDiscovery?' fx-discovery-main':''}`}
        >
          {user && terms.data?.accepted === false && (
            <div className="fx-terms-notice">
              <p>
                Please review Flixie’s current terms to keep using your account.
              </p>
              <button
                className="fx-button"
                onClick={() =>
                  setAction({
                    type: "terms",
                    version: text(terms.data?.version),
                  })
                }
              >
                Review terms
              </button>
            </div>
          )}
          <PendingSaveNotice hidden={action?.type==='login' || authPage} libraryError={library.error} retryLibrary={library.retry} onContinue={()=>{
            const selected=signupJourney().getSnapshot().pending;
            if (selected && !user) setAction({type:'login',save:pendingFilm(selected)});
          }}/>
          {user && session.offerImport && terms.data?.accepted && !authPage && route.page!=='import' && !pending && <aside className="fxt-invite">
            <div><strong>Bring your library to Flixie</strong><p>Start with your ratings and watchlist from Letterboxd or IMDb.</p></div>
            <Link className="fx-button fx-primary" to="/app/import" onNavigate={session.dismissImport}>Import library</Link>
            <button className="fx-text-button" onClick={session.dismissImport}>Maybe later</button>
          </aside>}
          <AnalyticsPlacement.Provider value={mobile ? setAnalyticsSpace : null}>
            {content()}
            {authPage && <AnalyticsSpace/>}
          </AnalyticsPlacement.Provider>
          {user && activePage === 'profile' && <div className="fx-mobile-account-tools"><button type="button" className="fx-button" onClick={() => void signOut()}><LogOut size={18} aria-hidden="true"/>Sign out</button></div>}
        </main>
        {user && footer}
        </div>
      </div>
      {!user && footer}
      {notificationsOpen && <NotificationPanel key={user.id} first={inbox} onClose={closeNotifications} onNavigate={() => setNotificationOwner(null)}/>}
      {action?.type === "terms" && user && (
        <TermsSheet
          version={action.version}
          onClose={() => setAction(null)}
          onAccepted={() => {
            setAction(null);
            terms.retry();
            setToast("Your terms acceptance has been saved");
          }}
        />
      )}
      {action?.type === "options" && (
        <WatchOptions
          key={`${action.film.kind}:${action.film.id}`}
          film={action.film}
          viewing={action.viewing}
          onClose={() => setAction(null)}
        />
      )}
      {action?.type === "choose-watch" && user && (
        <WatchFilmSearch key={user.id} watchlist={library.data ?? []}
          onSelect={film => setAction({ type: "log", film })} onClose={() => setAction(null)} />
      )}
      {action?.type === "log" && user && (
        <WatchLog
          key={`${user.id}:${action.film.id}`}
          film={action.film}
          onClose={() => setAction(null)}
          onSaved={(includedReview) => {
            memberCache.watched.snapshot=undefined;
            memberCache.diary.snapshot=undefined;
            memberCache.entries.snapshot=undefined;
            action.onSaved?.();
            setAction(null);
            setHistoryRevision(n => n + 1);
            refreshLibrary();
            setToast(includedReview ? "Your watch and review have been saved" : "Your film night is in your diary");
            if(!action.onSaved)navigate("/app/diary");
          }}
        />
      )}
      {action?.type === 'rate-show' && user && <ShowRating withReview key={`${user.id}:${action.film.id}`} film={action.film} onClose={() => setAction(null)} onSaved={() => { action.onSaved?.(); setAction(null); setHistoryRevision(n => n + 1); setToast('Your show rating has been saved'); }}/>}
      {action?.type === "plan-film" && user && (
        <WatchPlanComposer key={user.id} film={action.film} mode={action.mode} repeat={action.repeat} context={{viewer:{type:'solo'},place:'undecided'}}
          fromTitle={!!action.film} onBack={() => setAction(action.mode?{type:'picker',planStart:true}:null)} onClose={() => setAction(null)} onSaved={refreshPlans}
          onViewPlans={() => { setAction(null); navigate('/app/plans'); }}/>
      )}
      {action?.type==='picker'&&action.planStart&&user&&
        <Sheet title="Make a Watch Plan" presentation="modal" mobileFullScreen className="fx-plan-modal" onClose={()=>setAction(null)}>
          <div className="fx-plan-content fx-plan-start">
            <button className="fx-button" aria-label="I’ve picked a film" onClick={()=>setAction({type:'plan-film',mode:'one'})}><FilmIcon/><span>I’ve picked a film<small>Choose one film and invite someone.</small></span></button>
            <button className="fx-button" aria-label="Help us decide" onClick={()=>setAction({type:'plan-film',mode:'poll'})}><ListChecks/><span>Help us decide<small>Shortlist up to five films and vote together.</small></span></button>
            <button className="fx-button" aria-label="Let’s plan a night" onClick={()=>setAction({type:'plan-film',mode:'later'})}><CalendarDays/><span>Let’s plan a night<small>Start with the people or date. Pick a film later.</small></span></button>
            <button className="fx-button" onClick={()=>setAction({type:'picker'})}>Pick for Us</button>
          </div>
        </Sheet>}
      {action?.type === "picker" && !action.planStart && user && (
        <Picker
          key={user.id}
          initialMood={action.mood}
          initialFriend={action.friendId}
          together={action.together}
          onPlanSaved={refreshPlans}
          onViewPlans={() => { setAction(null); navigate('/app/plans'); }}
          onClose={() => setAction(null)}
          onChoose={(film) => {
            setAction(null);
            navigate(titlePath(film.id));
          }}
        />
      )}
      {action?.type === "login" && (
        <Sheet
          title={
            action.log ? "Log & rate" : signupFilm ? "Save to Watchlist" : action.save
              ? `Save ${action.save.title} for another night`
              : "Make Flixie yours"
          }
          onClose={() => setAction(null)}
        >
          <AuthForm
            initialJoin={Boolean(pending || action.log)}
            filmContext={signupFilm}
            intent={action.log ? 'log' : undefined}
            onComplete={() => {
              if (!action.log) setAction(null);
            }}
          />
        </Sheet>
      )}
      {action?.type === "plan" && (
        <WatchPlanPreview key={user?.id+':'+action.plan.id} plan={action.plan}
          onChanged={()=>{refreshPlans();setHistoryRevision(n=>n+1);}}
          onRepeat={repeat=>setAction({type:'plan-film',mode:'later',repeat})}
          onClose={() => setAction(null)} />
      )}
      {user && firstSave?.owner === memberOwner && (
        <FirstSaveScreen film={firstSave.film} saved={actions.saved}
          onClose={() => setFirstSave(null)}
          onSaved={film => {
            journey.recordSave(signupOwner(identity?.uid ?? user.externalId, user.id), film);
            setFirstSave(null);
            refreshLibrary();
            setToast(`${film.title} saved to your watchlist`);
            navigate('/app/watchlist');
          }}/>
      )}
      {user && <MobileNavigation active={activePage} backToWatchlist={backToWatchlist}/>}
      {user && <MobileAppPrompt />}
      {toast && (
        <div className="fx-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </RatingPreferences>
  );
}
