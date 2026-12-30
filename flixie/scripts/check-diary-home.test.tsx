import { readFileSync } from "node:fs";
import { DiaryViews } from "../src/web/WeeklyDiary";
import { DiaryRow, ReviewReader } from "../src/web/Diary";
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { act, createElement } from "react";
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import { homeSavedFilms, homeWatchlistPreview, homeWatchlistPreviewLimit } from "../src/web/homeSelection";
import {
  diaryCalendarDays,
  diaryDateKey,
  diaryMonthEntries,
  shiftDiaryMonth,
} from "../src/web/diaryDates";
import {
  currentCinemaStatus,
  cinemaFreshnessMs,
} from "../src/web/cinemaEvidence";
import { film, type DiaryEntry } from "../src/web/models";
import Footer from "../src/components/Footer";
import { FlixieApi } from "../src/web/api";

const movie = (id: number) => film({ id, title: `Film ${id}` });
test('Home watchlist shows twelve saved titles with Watch soon first, then nearest upcoming dates, then stable remaining order',()=>{
  const today=new Date(2026,11,14);
  const dated=(id:number,date:string,kind:'movie'|'show'='movie')=>film({id,title:`Title ${id}`,releaseDate:date},kind);
  const saved=[dated(1,'2000-01-01'),dated(2,'2027-08-12'),dated(3,'2026-12-18'),dated(4,'2026-12-15'),dated(5,'2026-12-14'),dated(6,'2026-12-15','show'),dated(7,'invalid'),...Array.from({length:12},(_,index)=>movie(index+10))];
  const soon=[saved[4],saved[0],movie(999)];
  const before=JSON.stringify({saved,soon});
  const result=homeWatchlistPreview(soon,saved,today);
  assert.equal(result.length,12);assert.equal(homeWatchlistPreviewLimit,12);
  assert.deepEqual(result.slice(0,7).map(item=>item.film.id),[5,1,4,6,3,2,7]);
  assert.deepEqual(result.filter(item=>item.watchSoon).map(item=>item.film.id),[5,1]);
  assert.equal(result[0].upcomingDate,null,'today is not an upcoming calendar date');
  assert.equal(result[2].upcomingDate,'2026-12-15');
  assert.equal(JSON.stringify({saved,soon}),before,'selection must not reorder input state');
});
test('Home watchlist keeps film/TV identities distinct and ignores removed, duplicate, invalid and missing dates',()=>{
  const now=new Date(2026,11,14);
  const saved=[movie(348),film({id:348,title:'Separate TV title',firstAirDate:'2026-12-15'},'show'),film({id:2,releaseDate:'2026-02-30'}),film({id:3,releaseDate:'2026-12-16T00:00:00.000Z'}),film({id:4,releaseDate:'2026-12'}),movie(348)];
  const selected=homeWatchlistPreview([movie(999),movie(348),movie(348)],saved,now);
  assert.deepEqual(selected.map(item=>`${item.film.kind}:${item.film.id}`),['movie:348','show:348','movie:3','movie:2','movie:4']);
  assert.deepEqual(selected.filter(item=>item.upcomingDate).map(item=>item.upcomingDate),['2026-12-15','2026-12-16']);
  assert.equal(selected.filter(item=>item.watchSoon).length,1);
  assert.deepEqual(homeWatchlistPreview([movie(999)],[],now),[],'a stale Watch soon response cannot restore a removed saved title');
  assert.equal(homeWatchlistPreview([], [movie(1)], now).length,1);
});
const entry = (id: string, watchedAt: string | null) =>
  ({
    id,
    watchedAt,
    movie: movie(348),
    rating: 8,
    notes: "",
    watchedAtCinema: false,
    review: null,
  }) as DiaryEntry;
test("wide Home adds distinct actual saved films, prioritises Watch soon, and never treats shows as films", () => {
  const soon = [movie(348), movie(1368337)];
  const saved = [
    movie(348),
    film({ id: 99, title: "Show" }, "show"),
    movie(634649),
    movie(100),
  ];
  const result = homeSavedFilms(soon, saved);
  assert.deepEqual(
    result.map(({ film, watchSoon }) => [film.id, watchSoon]),
    [
      [348, true],
      [1368337, true],
      [634649, false],
    ],
  );
  assert.deepEqual(homeSavedFilms([], []), []);
  assert.equal(saved.length, 4);
  assert.equal(soon.length, 2);
});
test("calendar preserves watched date, leap days, Monday alignment, year transitions and undated entries", () => {
  assert.equal(diaryDateKey("2026-11-14T00:00:00.000Z"), "2026-11-14");
  assert.equal(diaryDateKey("2026-11-14"), "2026-11-14");
  for (const value of [null, "", "2026-02-30", "invalid"])
    assert.equal(diaryDateKey(value), null);
  const days = diaryCalendarDays("2024-02");
  assert.equal(days[0], null);
  assert.equal(days[3], "2024-02-01");
  assert(days.includes("2024-02-29"));
  assert.equal(days.length % 7, 0);
  assert.equal(shiftDiaryMonth("2026-12", 1), "2027-01");
  assert.equal(shiftDiaryMonth("2026-01", -1), "2025-12");
  const entries = [
    entry("a", "2026-11-14"),
    entry("b", "2026-10-31"),
    entry("c", null),
  ];
  assert.deepEqual(
    diaryMonthEntries(entries, "2026-11").map((e) => e.id),
    ["a"],
  );
  assert.equal(entries.length, 3);
});
test("cinema badge requires fresh positive membership for the exact country and known source", () => {
  const now = Date.UTC(2026, 10, 15, 12);
  const listed = {
    region: "GB",
    inCinemas: true,
    source: "TMDB now playing",
    checkedAt: new Date(now - 1000).toISOString(),
  };
  assert(currentCinemaStatus(listed, "GB", now));
  for (const bad of [
    { ...listed, region: "US" },
    { ...listed, inCinemas: null },
    { ...listed, source: "release date" },
    { ...listed, checkedAt: new Date(now - cinemaFreshnessMs).toISOString() },
    { ...listed, checkedAt: new Date(now + 1000).toISOString() },
    {},
  ])
    assert.equal(currentCinemaStatus(bad, "GB", now), null);
});

test('calendar stacks up to three posters for multiple watches and selecting the day retains every entry', async () => {
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/app/diary'});
  const globals=['window','document','navigator','IS_REACT_ACT_ENVIRONMENT'] as const;
  const previous=globals.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)] as const);
  for(const [key,value] of [['window',dom.window],['document',dom.window.document],['navigator',dom.window.navigator],['IS_REACT_ACT_ENVIRONMENT',true]] as const)
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  const root=createRoot(dom.window.document.getElementById('root')!);
  const today=new Date(),month=String(today.getMonth()+1).padStart(2,'0');
  const date=(day:number)=>`${today.getFullYear()}-${month}-${String(day).padStart(2,'0')}`;
  const entries=Array.from({length:4},(_,index)=>Array.from({length:index+1},(_,watch)=>({...entry(`${index}-${watch}`,date(index+10)),movie:movie(348+watch)}))).flat();
  try {
    await act(async()=>root.render(createElement(DiaryViews,{entries})));
    const calendar=[...dom.window.document.querySelectorAll('button')].find(button=>button.textContent==='Calendar')!;
    await act(async()=>calendar.click());
    for(let count=1;count<=4;count++){
      const day=dom.window.document.querySelector<HTMLButtonElement>(`.fx-calendar-day[aria-label$=", ${count} ${count===1?'watch':'watches'}"]`)!;
      assert(day);
      const posters=day.querySelector('.fx-calendar-posters')!;
      assert.equal(posters.getAttribute('data-count'),String(Math.min(count,3)));
      assert.equal(posters.getAttribute('aria-hidden'),'true');
      assert.equal(posters.querySelectorAll('.fx-poster').length,Math.min(count,3));
      assert.equal(day.querySelector('small')?.textContent,count>1?`×${count}`:'');
      await act(async()=>day.click());
      assert.equal(day.getAttribute('aria-pressed'),'true');
      assert.equal(dom.window.document.querySelectorAll('.fx-calendar-selection .fx-diary-entry').length,count);
    }
    const previousMonth=dom.window.document.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')!;
    await act(async()=>previousMonth.click());
    assert.equal(dom.window.document.querySelectorAll('.fx-calendar-selection .fx-diary-entry').length,0);
    const nextMonth=dom.window.document.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!;
    await act(async()=>nextMonth.click());
    assert.equal(dom.window.document.querySelectorAll('.fx-calendar-selection .fx-diary-entry').length,10);
    const button=(name:string)=>[...dom.window.document.querySelectorAll('button')].find(b=>b.textContent===name||b.getAttribute('aria-label')===name)!;
    const first=dom.window.document.querySelector<HTMLButtonElement>('.fx-calendar-day.fx-has-watches')!;
    await act(async()=>first.click());
    await act(async()=>button('Week').click());
    assert.equal(dom.window.document.querySelectorAll('.fx-calendar-day').length,7);
    const range=button('Jump to date').textContent;
    const day=dom.window.document.querySelector<HTMLButtonElement>('.fx-calendar-day.fx-has-watches')!;
    await act(async()=>day.click());
    assert.equal(dom.window.document.querySelectorAll('.fx-diary-entry').length,1);
    await act(async()=>button('Next week').click());
    assert.notEqual(button('Jump to date').textContent,range);
    await act(async()=>button('Previous week').click());
    assert.equal(button('Jump to date').textContent,range);
    const grid=dom.window.document.querySelector('.fx-month-grid')!;
    const swipe=async(x:number,y:number)=>act(async()=>{
      const touch={clientX:175,clientY:140};
      grid.dispatchEvent(new dom.window.TouchEvent('touchstart',{bubbles:true,touches:[touch as Touch]}));
      grid.dispatchEvent(new dom.window.TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[{clientX:x,clientY:y} as Touch]}));
    });
    await swipe(125,260);
    assert.equal(button('Jump to date').textContent,range,'vertical scroll keeps the week');
    await swipe(35,135);
    assert.notEqual(button('Jump to date').textContent,range);
    await swipe(285,148);
    assert.equal(button('Jump to date').textContent,range);
    await act(async()=>button('Month').click());
    assert.equal(dom.window.document.querySelectorAll('.fx-diary-entry').length,10);
  } finally {
    await act(async()=>root.unmount());dom.window.close();
    for(const [key,descriptor] of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);
  }
});
test("cinema lookup is anonymous and country specific", async () => {
  let path = "";
  const api = new FlixieApi(
    "http://127.0.0.1:3000",
    () => null,
    async (p, options) => {
      path = String(p);
      assert.equal(
        (options?.headers as Record<string, string>).Authorization,
        undefined,
      );
      return new Response("{}");
    },
  );
  await api.cinemaStatus(348, "GB");
  assert.equal(
    path,
    "http://127.0.0.1:3000/movies/348/cinema-status?region=GB",
  );
});
test("shared footer retains corporate, app-review and real store destinations on all shell variants", () => {
  for (const compact of [true, false]) {
    const html = renderToStaticMarkup(
      createElement(Footer, { year: 2026, compact }),
    );
    for (const path of [
      "/films",
      "/app",
      "/features",
      "/about",
      "/faqs",
      "/contact",
      "/privacy",
      "/terms",
      "/contact#account-deletion",
    ])
      assert(html.includes(`href="${path}"`), path);
    assert(html.includes("apps.apple.com"));
    assert(html.includes("play.google.com"));
    assert(html.includes("data-shared-footer"));
    assert.equal((html.match(/id="main-footer"/g) ?? []).length, 1);
  }
});


test('diary list never expands a review body or spoiler title into the row', () => {
  const watched = {...entry('reviewed', '2026-11-14'), notes:'Private diary memory', review:{id:'review-1', title:'Spoiler title', body:'Spoiler body', containsSpoilers:true}};
  const html=renderToStaticMarkup(createElement(DiaryRow,{entry:watched}));
  assert(html.includes('Private diary memory')); assert(html.includes('Read your review')); assert(html.includes('Spoilers'));
  assert(!html.includes('Spoiler title')); assert(!html.includes('Spoiler body')); assert(!html.includes('<details'));
});
test('opened reader protects both spoiler title and body, keeps private notes separate, and supports untitled reviews', () => {
  const watched = {...entry('reviewed', '2026-11-14'), notes:'Private diary memory', review:{id:'review-1', title:'Spoiler title', body:'Spoiler body', containsSpoilers:true}};
  const hidden=renderToStaticMarkup(createElement(ReviewReader,{entry:watched,onClose:()=>{}}));
  assert(hidden.includes('Reveal review')); assert(!hidden.includes('Spoiler body')); assert(!hidden.includes('Spoiler title')); assert(!hidden.includes('Private diary memory'));
  const visible=renderToStaticMarkup(createElement(ReviewReader,{entry:{...watched,review:{...watched.review,title:'',body:'Public review body',containsSpoilers:false}},onClose:()=>{}}));
  assert(visible.includes('Public review body')); assert(!visible.includes('Reveal review')); assert(!visible.includes('Private diary memory')); assert(!visible.includes('<h3></h3>'));
});


test('native button palette keeps readable text in both website themes', () => {
  const css=readFileSync(new URL('../src/theme.css',import.meta.url),'utf8')+readFileSync(new URL('../src/web/web.css',import.meta.url),'utf8');
  assert(css.includes('--fx-brand: #7c4dff;'));
  assert(css.includes('--fx-gold: light-dark(#8c630e, #ffc857);'));
  assert(css.includes('--fx-danger: light-dark(#ad3c50, #e57373);'));
  assert(css.includes('--fx-share: light-dark(#185ab0, #5599ff);'));
  assert(css.includes('color-scheme: light dark;'));
  assert(css.includes('--fx-brand-shade: #6534e8;'));
  assert.match(css, /\.fx-button\.fx-primary:hover\s*\{[^}]*background: var\(--fx-brand-shade\);[^}]*filter: none;/);
  const luminance=(hex:string)=>{const rgb=hex.match(/\w\w/g)!.map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
  const contrast=(a:string,b:string)=>{const values=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05);};
  for(const [text,bg] of [['ffffff','7c4dff'],['ffffff','6534e8'],['ad3c50','ffffff'],['8c630e','ffffff'],['185ab0','ffffff'],['e57373','1e1f30'],['ffc857','1e1f30'],['5599ff','1e1f30']]) assert(contrast(text,bg)>=4.5,`${text} on ${bg}`);
  // The saved control is native gold with dark ink in both themes.
  const actions=readFileSync(new URL('../src/web/home-layout.css',import.meta.url),'utf8');
  const selected=actions.match(/fx-title-watchlist\[aria-pressed="true"\]\s*\{([^}]+)/)![1];
  assert(selected.includes('color: #261735;'));
  assert(selected.includes('background: #ffc857;'));
  assert(contrast('261735','ffc857')>=4.5,'saved watchlist label on native gold');
  const bookmark = css.match(/\.fx-save-film\[aria-pressed="true"\]\s*\{([^}]+)/)![1];
  assert(bookmark.includes('background: light-dark(var(--fx-brand), var(--fx-chrome-bg))'));
  assert(bookmark.includes('color: light-dark(#fff, var(--fx-gold))'));
  assert(contrast('ffc857','10111b')>=4.5,'saved poster bookmark on navy');
});

test('Home and the initial loading screen share the same background in both themes', () => {
  const theme = readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');
  const boot = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\s/g, '');
  const background = 'light-dark(#f3edfc,#10111b)';
  assert(theme.replace(/\s/g, '').includes('--fx-bg:' + background));
  for (const selector of ['html,body', '#flixie-boot']) {
    const rule = boot.split(selector + '{')[1].split('}')[0];
    assert(rule.includes('background:' + background), selector);
  }
});
