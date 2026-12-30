import {useContext, useEffect, useRef, useState, type FormEventHandler} from 'react';
import {House, LogOut, Menu, Search} from 'lucide-react';
import { Avatar, Link, Wordmark } from './components';
import { SessionContext } from './auth';
import { signupEntry, signupJourney } from './signupJourney';

export default function PublicBrowseHeader({returnTo='/films',query,onQueryChange,onSearch,authPage,fullPageNavigation=false}: {
  returnTo?:string;
  query?:string;
  onQueryChange?:(query:string)=>void;
  onSearch?:FormEventHandler<HTMLFormElement>;
  authPage?:'join'|'sign-in';
  fullPageNavigation?:boolean;
}) {
  // Public shells can render without account state during prerendering. Once a
  // session is present, reflect that same account used by the page's actions.
  const session=useContext(SessionContext),user=session?.user;
  const next=encodeURIComponent(returnTo);
  const path=returnTo.split(/[?#]/,1)[0];
  const browse=!authPage&&['/','/app','/app/search','/app/explore'].includes(path);
  const picksPage=path==='/picks'||path.startsWith('/picks/');
  const cataloguePage=path==='/films'||path==='/app/search'||/^\/(movies|shows|people)\//.test(path);
  const navigation=[
    {href:'/',label:'Home',active:!authPage&&path==='/'},
    {href:'/films',label:'Films & TV',active:!authPage&&cataloguePage},
    {href:'/picks',label:'Flixie Picks',active:!authPage&&picksPage},
  ];
  const [searchOpen,setSearchOpen]=useState(false);
  const input=useRef<HTMLInputElement>(null),searchToggle=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{setSearchOpen(false);if(menu.current)menu.current.open=false;},[returnTo]);
  useEffect(()=>{if(searchOpen)input.current?.focus();},[searchOpen]);
  return <header className="fx-top fx-public-top" data-auth-page={Boolean(authPage)} onClickCapture={event=>{
    const link=(event.target as Element).closest('a');
    if(link?.getAttribute('href')?.startsWith('/app/join'))signupJourney().entry(signupEntry(returnTo));
  }} onKeyDown={event=>{
    if(event.key==='Escape'){
      if(menu.current?.open){menu.current.open=false;menu.current.querySelector('summary')?.focus();}
      else if(searchOpen){setSearchOpen(false);searchToggle.current?.focus();}
    }
  }}>
    <details className="fx-public-menu" ref={menu} onToggle={event=>{if(event.currentTarget.open)setSearchOpen(false);}}>
      <summary aria-label="Open navigation menu"><Menu size={23} aria-hidden="true"/></summary>
      <nav className="fx-public-menu-panel" aria-label="Public navigation">
        {navigation.map(item=><a key={item.href} href={item.href} aria-current={item.active?'page':undefined}>{item.label}</a>)}
        <a href="/features">Features</a><a href="/about">About Flixie</a><a href="/welcome">Meet Flixie</a><a href="/faqs">FAQs</a><a href="/contact">Contact &amp; support</a>
        {user||session?.identity ? <Link to="/app/watchlist" reloadDocument={fullPageNavigation}>Your watchlist</Link> : !session?.loading && <Link to={`/app/join?next=${next}`} reloadDocument={fullPageNavigation}>Create an account</Link>}
      </nav>
    </details>
    <Wordmark to="/" reloadDocument={fullPageNavigation}/>
    <a className="fx-public-compact-brand-link" href="/" aria-label="Flixie Home"><img src="/web/flixie-f.png" alt="" width={32} height={32}/></a>
    {browse&&<nav className="fxd-public-links" aria-label="Browse Flixie">
      <Link to="/" aria-current={path==='/'||path==='/app'?'page':undefined}><House size={18}/>Home</Link>
      <Link to="/app/search" aria-current={path==='/app/search'?'page':undefined}><Search size={18}/>Search</Link>
    </nav>}
    <div className="fx-public-search-row" data-mobile-open={searchOpen}>
      <nav className="fx-public-nav" aria-label="Main navigation">
        {navigation.map(item=><a key={item.href} href={item.href} className={item.href==='/'?'fx-public-home':undefined} aria-current={item.active?'page':undefined}>{item.label}</a>)}
      </nav>
      <form id="fx-public-search" className="fx-search" action="/app/search" method="get" role="search" onSubmit={onSearch}>
        <input ref={input} name="q" type="search" aria-label="Search films, shows and people" placeholder="Search films, shows & people" value={query} onChange={onQueryChange?event=>onQueryChange(event.target.value):undefined}/>
        <button type="submit" aria-label="Search"><Search size={19} aria-hidden="true"/></button>
      </form>
    </div>
    <div className="fx-top-actions">
      <button ref={searchToggle} type="button" className="fx-icon-button fx-public-search-toggle" aria-label="Search films, shows and people" aria-expanded={searchOpen} aria-controls="fx-public-search" onClick={()=>{if(menu.current)menu.current.open=false;setSearchOpen(open=>!open);}}><Search size={22} aria-hidden="true"/></button>
      {user ? <>
        <button type="button" className="fx-icon-button fx-header-sign-out" aria-label="Sign out" onClick={()=>void session?.signOut()}><LogOut size={18} aria-hidden="true"/></button>
        <Link to="/app/profile" reloadDocument={fullPageNavigation} className="fx-header-profile" aria-label="Your profile"><Avatar person={user}/></Link>
      </> : session?.loading ? <span className="fx-text-button" role="status">Checking account…</span> : session?.identity ? <Link to="/app" reloadDocument={fullPageNavigation} className="fx-text-button">Your account</Link> : <>
        <Link to={`/app/sign-in?next=${next}`} reloadDocument={fullPageNavigation} className="fx-text-button fx-guest-sign-in" aria-current={authPage==='sign-in'?'page':undefined}>Sign in</Link>
        <Link to={`/app/join?next=${next}`} reloadDocument={fullPageNavigation} className="fx-button fx-primary fx-guest-join" aria-current={authPage==='join'?'page':undefined}><span className="fxp-signup-full">Start my watchlist</span>{browse&&<span className="fxp-signup-short">Join free</span>}</Link>
      </>}
      <a href="/download" className="fx-button fx-primary fx-public-use-app">Use app</a>
    </div>
  </header>;
}
