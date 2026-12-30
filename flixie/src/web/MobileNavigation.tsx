import { useLayoutEffect, useRef } from 'react';
import { BookOpen, Bookmark, CalendarDays, Home, UserRound, Users } from 'lucide-react';
import { Link } from './components';
import type { WebRoute } from './routing';

export const appNavigation = [
  { page:'home', href:'/app', Icon:Home, label:'Home', mobileLabel:'Home' },
  { page:'watchlist', href:'/app/watchlist', Icon:Bookmark, label:'Watchlist', mobileLabel:'Watchlist' },
  { page:'diary', href:'/app/diary', Icon:BookOpen, label:'Film diary', mobileLabel:'Diary' },
  { page:'friends', href:'/app/friends', Icon:Users, label:'Friends', mobileLabel:'Friends' },
  { page:'plans', href:'/app/plans', Icon:CalendarDays, label:'Watch Plans', mobileLabel:'Plans' },
  { page:'profile', href:'/app/profile', Icon:UserRound, label:'You', mobileLabel:'You' },
] as const;
export const desktopNavigation = [
  appNavigation[0],
  { page:'explore', href:'/app/explore', label:'Explore' },
  ...appNavigation.filter(item => item.page !== 'home' && item.page !== 'profile'),
];
export function activeNavigation(route:WebRoute,ownerId:string) {
  if(route.page==='settings'||route.page==='import') return 'profile';
  if(route.page==='user-profile') return route.id===ownerId?'profile':'friends';
  if(['title','person','search'].includes(route.page)) return 'home';
  return appNavigation.find(item=>item.page===route.page)?.page??null;
}
export default function MobileNavigation({active, backToWatchlist}:{active:ReturnType<typeof activeNavigation>; backToWatchlist?: () => void}) {
  const ref=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const nav=ref.current,root=nav?.closest<HTMLElement>('.flixie-web');
    if(!nav||!root)return;
    // Labels keep their intrinsic width in both layouts. Watching the names
    // also catches font loading and text-only zoom without a window resize.
    const labels = Array.from(nav.querySelectorAll<HTMLElement>('.fx-mobile-tab > span'));
    const update=()=>{
      const style = window.getComputedStyle(nav);
      const available = nav.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const widths = labels.map(label => label.getBoundingClientRect().width);
      const required = widths.reduce((sum, width) => sum + width, 0)
        + (labels.length - 1) * parseFloat(style.columnGap);
      nav.toggleAttribute('data-selected-label', available > 0 && required > available);
      const height=Math.ceil(nav.getBoundingClientRect().height);
      if(height){root.style.setProperty('--fx-bottom-nav-height',`${height}px`);root.dataset.mobileNav='true';}
      else{root.style.removeProperty('--fx-bottom-nav-height');delete root.dataset.mobileNav;}
    };
    update();
    // Changing label mode changes the observed bar's height. Apply it outside
    // the observer's resize cycle, once per frame during zoom or rotation.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    });
    observer.observe(nav);
    labels.forEach(label => observer.observe(label));
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      root.style.removeProperty('--fx-bottom-nav-height');
      delete root.dataset.mobileNav;
    };
  },[]);
  return <nav ref={ref} className="fx-mobile-nav" aria-label="Main navigation">
    {appNavigation.filter(item=>item.page!=='profile').map(({page,href,Icon,label,mobileLabel})=><Link key={page} to={href} onFollow={page === 'watchlist' ? backToWatchlist : undefined} className="fx-mobile-tab" aria-label={label} aria-current={active===page?'page':undefined} onNavigate={()=>requestAnimationFrame(()=>document.getElementById('web-main')?.focus({preventScroll:true}))}>
      <Icon size={21} aria-hidden="true"/><span>{mobileLabel}</span>
    </Link>)}
  </nav>;
}
