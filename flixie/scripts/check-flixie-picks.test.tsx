import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import {act} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import PicksPage, {PicksHomeCarousel, PicksHomeSection, PickArticle, PickCard} from '../src/editorial/PicksPage';
import PublicBrowseHeader from '../src/web/PublicBrowseHeader';
import {flixiePicks,pickPath,pickPosterPath,pickCoverFilms} from '../src/editorial/flixiePicks';
import {guideLinksFor, linksForPath, titleLinksFromIndex} from '../src/editorial/guideLinks';
import { TitlePickTeaser, GuideNavigation } from '../src/editorial/GuideNavigation';
import {pageFromPath} from '../src/site';
import {safeNext} from '../src/web/routing';
import {renderHead} from '../src/seo';

const pick=flixiePicks[0];
test('published guides link from their featured titles and related reading only while published', () => {
  const january = {...pick, slug: 'january-2027-movie-release-dates-uk-us',
    films: [{...pick.films[0], mediaId: 621304, mediaKind: 'movie' as const}]};
  const avengers = {...pick, subjectMovieId: 1003596, slug: 'what-to-watch-before-avengers-doomsday',
    films: [{...pick.films[0], mediaId: 84958, mediaKind: 'show' as const}]};
  const [dates, watchOrder] = guideLinksFor([january, avengers]);
  assert.equal(dates.href, pickPath(january));
  assert.ok(dates.from.includes('/movies/621304'));
  assert.ok(dates.from.includes('/picks/december-2026-uk-cinema-picks'));
  assert.ok(!dates.from.includes(dates.href));
  assert.ok(watchOrder.from.includes('/movies/1003596'));
  assert.ok(watchOrder.from.includes('/shows/84958'));
  assert.ok(!watchOrder.from.includes('/movies/84958'));
  assert.deepEqual(guideLinksFor([avengers]), [watchOrder]);
  assert.deepEqual(guideLinksFor([]), []);
});

test('Home uses the Picks list summary for counts and cover posters without needing article content', () => {
  const summary = {...pick, intro:[], closing:'', closingTitle:'', mediaCount:12, hasShows:true,
    films:pickCoverFilms(pick).slice(0,4).map(film => ({...film, paragraphs:[], cue:''}))};
  const {document} = new JSDOM(renderToStaticMarkup(<PicksHomeCarousel items={[summary]}/>)).window;
  assert.match(document.querySelector('.fx-pick-meta')!.textContent!, /12 titles/);
  assert.equal(document.querySelectorAll('.fx-pick-poster').length, 4);
});

test('the public Picks page and homepage teaser expose the real rewatch post with four complete posters',async()=>{
  for(const element of [<PicksPage/>,<PicksHomeSection/>]){
    const {document}=new JSDOM(renderToStaticMarkup(element)).window;
    assert(document.querySelector(`a[href="${pickPath(pick)}"]`));
    assert.equal(document.querySelectorAll('.fx-pick-card-art img').length,4);
    assert.equal(new Set([...document.querySelectorAll<HTMLImageElement>('.fx-pick-card-art img')].map(image=>image.src)).size,4);
    if (document.querySelector('.fx-picks-home')) {
      const link = document.querySelector('.fx-guide-link')!;
      assert.equal(link.getAttribute('href'), pickPath(pick));
      assert.equal(link.querySelector('h3')?.textContent, pick.title);
      assert(link.querySelector('.fx-pick-card-art') && link.querySelector('.fx-pick-meta'));
    } else assert(document.querySelector('.fx-pick-card-copy')?.textContent?.includes('Read the picks'));
  }
  for(const film of pick.films)await access('public'+pickPosterPath(film));
  assert.equal(pickCoverFilms(pick).length,4);
  const first = pick.films[2].id;
  const repaired = pickCoverFilms({...pick, coverFilmIds:[first,first,'missing']});
  assert.equal(repaired[0].id,first);
  assert.equal(new Set(repaired.map(film => film.id)).size,4);
});

test('the complete article has eight real film destinations, approved paragraphs and primary-source references',()=>{
  const {document}=new JSDOM(renderToStaticMarkup(<PicksPage pick={pick}/>)).window;
  assert.equal(document.querySelectorAll('h1').length,1);
  assert.equal(document.querySelector('h1')?.textContent,pick.title);
  assert.equal(document.querySelectorAll('.fx-pick-film').length,8);
  assert.deepEqual(pick.films.map(film=>film.movieId),[329865,11324,419430,77,38,10494,290098,965150]);
  for(const film of pick.films){
    const section=document.getElementById('pick-film-'+film.id)!;
    assert(section.querySelector(`a[href="/movies/${film.movieId}"]`));
    assert(section.textContent?.includes(film.cue));
    for(const paragraph of film.paragraphs)assert(section.textContent?.includes(paragraph));
    assert(document.querySelector(`.fx-pick-sources a[href="${film.source}"]`));
  }
  assert(document.querySelector('.fx-public-menu-panel a[aria-current=page][href="/picks"]'));
  assert(document.querySelector('.site-footer a[href="/picks"]'));
  assert(document.querySelector('.fx-pick-sources')?.textContent?.includes('1998'));
});

test('published snapshots are indexable and new admin slugs use the public reader',()=>{
  assert.equal(pageFromPath('/picks'),'picks');
  assert.equal(pageFromPath(pickPath(pick)),`pick-${pick.slug}`);
  assert.equal(pageFromPath('/picks/not-published'),'pickReader');
  assert.equal(safeNext(pickPath(pick)),pickPath(pick));
  assert.equal(safeNext('/picks'),'/picks');
  assert.equal(safeNext(pickPath(pick)+'#pick-film-arrival'),pickPath(pick)+'#pick-film-arrival');
  for(const value of ['//evil.invalid/picks','/picks/../settings','https://evil.invalid/picks'])assert.equal(safeNext(value),'/app');
  const graph=JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(renderHead(`pick-${pick.slug}`))![1])['@graph'];
  assert.equal(graph.find((entry:Record<string,unknown>)=>entry['@type']==='BlogPosting').headline,pick.title);
  assert.equal(graph.find((entry:Record<string,unknown>)=>entry['@type']==='ItemList').itemListElement.length,8);
  assert.equal(graph.find((entry:Record<string,unknown>)=>entry['@type']==='ItemList').itemListOrder,'https://schema.org/ItemListUnordered');
  assert.equal(graph.find((entry:Record<string,unknown>)=>entry['@type']==='BlogPosting').datePublished,pick.publishedAt);
});

test('the film jump closes after a choice and public account links retain real document navigation',async()=>{
  const dom=new JSDOM('<div id="picks-test"></div>',{url:'https://www.flixie.co.uk'+pickPath(pick)});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(dom.window.document.getElementById('picks-test')!);
  try{
    await act(async()=>root.render(<><PublicBrowseHeader returnTo={pickPath(pick)} fullPageNavigation/><PickArticle pick={pick}/></>));
    const details=dom.window.document.querySelector<HTMLDetailsElement>('.fx-pick-jump')!;
    details.open=true;
    const jump=details.querySelector<HTMLAnchorElement>('a[href="#pick-film-aftersun"]')!;
    await act(async()=>jump.click());
    assert.equal(details.open,false);
    const account=dom.window.document.querySelector<HTMLAnchorElement>('a.fx-guest-sign-in')!;
    let preventedByComponent: boolean | undefined;
    dom.window.document.addEventListener('click',event=>{preventedByComponent=event.defaultPrevented;event.preventDefault();},{once:true});
    const click=new dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
    account.dispatchEvent(click);
    assert.equal(preventedByComponent,false,'Standalone editorial pages must load the account page');
    assert.equal(new URL(account.href).searchParams.get('next'),pickPath(pick));
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('each article cover refers to real unique film records, and artwork is local',async()=>{
  const raw=JSON.parse(await readFile('src/editorial/flixie-picks.json','utf8'));
  assert.equal(raw.schemaVersion,1);
  for(const post of flixiePicks){
    assert.equal(new Set(post.films.map(film=>film.id)).size,post.films.length);
    assert.equal(new Set(post.films.map(film=>film.movieId)).size,post.films.length);
    for(const id of post.coverFilmIds)assert(post.films.some(film=>film.id===id));
    for(const film of post.films)assert((await readFile('public'+pickPosterPath(film))).length>1000);
  }
});


test('missing catalogue artwork has a labelled poster fallback and keeps the real film link',()=>{
 const film={...pick.films[0],poster:'',posterPath:''};
 const post={...pick,films:[film],coverFilmIds:[film.id],mediaCount:1};
 const {document}=new JSDOM(renderToStaticMarkup(<PickArticle pick={post}/>)).window;
 assert(document.querySelector('[role="img"][aria-label="Poster unavailable for Arrival"]'));
 assert(document.querySelector('a[href="/movies/329865"]'));
 assert(document.querySelector('.fx-pick-meta')?.textContent?.includes('1 film'));
});


test('TV and mixed posts have accurate public navigation and artwork labels',()=>{
 const show={...pick.films[0],id:'show-1399',title:'Game of Thrones',year:2011,mediaKind:'show' as const,mediaId:1399,poster:'',posterPath:'',paragraphs:['Fictional test writing.'],cue:'',source:''};
 for(const films of [[show],[pick.films[0],show]]){
  const post={...pick,title:'Fictional TV and film fixture',films,coverFilmIds:films.map(film=>film.id),mediaCount:films.length,hasShows:true};
  const {document}=new JSDOM(renderToStaticMarkup(<><PickCard pick={post}/><PickArticle pick={post}/></>)).window;
  assert(document.querySelector('[aria-label="A selection of titles in this pick"]'));
  assert(document.querySelector('[aria-label="Titles in this pick"]'));
  assert(document.querySelector('.fx-pick-jump summary')?.textContent?.includes('Jump to a title'));
  assert.equal(document.querySelector('.fx-pick-sources summary')?.textContent,'Title details & artwork');
  assert(document.querySelector('a[href="/shows/1399"]'));
 }
});

test('any published title list links every film, including non-covers, with no show ID collisions', () => {
  const article = {...pick, slug:'unexpected-seasonal-post', subjectMovieId:329865};
  const another = {...pick, slug:'any-other-slug', films:[pick.films[7]]};
  const tv = {...pick, slug:'television', films:[{...pick.films[7], mediaKind:'show' as const, mediaId:965150}]};
  const links = guideLinksFor([article, another, tv]);
  assert.equal(links[0].from.filter((p)=>p==='/movies/329865').length,1);
  assert.deepEqual(linksForPath(links,'/movies/965150').map((link)=>link.href),
    ['/picks/unexpected-seasonal-post','/picks/any-other-slug']);
  assert.deepEqual(linksForPath(links,'/shows/965150').map((link)=>link.href),['/picks/television']);
  assert.equal(linksForPath(links,'/movies/12').length,0);
  assert.throws(()=>titleLinksFromIndex('movies', {items:[{movieIds:[123],post:{...pick,slug:'../broken'}}]}));
});

test('movie pages lead with the newest direct subject, then other mentions newest first', () => {
  const movie = {...pick.films[0],mediaKind:'movie' as const,mediaId:1003596};
  const roundup = {...pick,slug:'new-releases',title:'In cinemas',films:[movie],publishedAt:'2027-01-01T00:00:00Z'};
  const watch = {...pick,slug:'watch-order',title:'Watch order',subjectMovieId:1003596,publishedAt:'2026-12-13T00:00:00Z'};
  const cast = {...watch,slug:'cast-films',title:'Other roles',publishedAt:'2026-12-28T00:00:00Z'};
  const other = {...roundup,slug:'another-film',title:'After Alien',subjectMovieId:348,publishedAt:'2026-12-23T00:00:00Z'};
  const posts = [other,watch,roundup,cast];
  const live = titleLinksFromIndex('movies', {items:posts.map(post=>({movieIds:[1003596], post}))});
  for (const links of [guideLinksFor(posts),live]) {
    assert.deepEqual(linksForPath(links,'/movies/1003596').map(link=>link.label),
      [cast.title,watch.title,roundup.title,other.title]);
  }
});

test('visiting a movie finds new Picks between builds and drops archived links on return', async (t) => {
  const dom = new JSDOM('<div id="root"></div>', {url:'https://www.flixie.co.uk/movies/965150', pretendToBeVisual:true});
  const {window} = dom;
  const old = {window:globalThis.window, document:globalThis.document, fetch:globalThis.fetch};
  Object.assign(globalThis, {window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true});
  let items = ['new-one','new-two'].map((slug)=>({movieIds:[965150],
    post:{...pick,slug,title:slug,films:pickCoverFilms(pick)}}));
  const reads: string[] = [];
  globalThis.fetch = async (url, options) => {
    assert.equal(options?.credentials,'omit');
    reads.push(new URL(String(url)).pathname);
    return Response.json({items});
  };
  const {createRoot} = await import('react-dom/client');
  const element=window.document.getElementById('root')!;
  const root=createRoot(element);
  t.after(async()=>{ await act(async()=>root.unmount());Object.assign(globalThis,old);window.close(); });
  async function visit(id:number) {
    const path='/movies/'+id;
    await act(async()=>{root.render(<><TitlePickTeaser path={path}/><GuideNavigation path={path}/></>);});
  }
  await act(async()=>root.render(<><TitlePickTeaser path="/movies/965150" initial/><GuideNavigation path="/movies/965150" initial/></>));
  assert.equal(reads.length,0,'The static shell leaves the refresh to the interactive page');
  await visit(965150);
  assert.deepEqual(reads,['/picks/links/movies']);
  assert.deepEqual([...element.querySelectorAll('.fx-film-picks a')].map((a)=>a.getAttribute('href')),
    ['/picks-reader?post=new-one','/picks-reader?post=new-two']);
  assert.equal(element.querySelectorAll('.fx-film-pick-art img').length,4);
  assert.equal(element.querySelectorAll('.fx-guide-navigation a').length,2);
  await visit(34);
  assert.equal(element.querySelector('a'),null);
  items=[];
  await visit(965150);
  assert.equal(element.querySelector('a'),null);
  assert.equal(safeNext('/picks-reader?post=new-one#pick-film-arrival'),'/picks-reader?post=new-one#pick-film-arrival');
});

test('TV subject guides outrank mentions, including shows beyond the cover and films with the same ID', () => {
  const loki = { ...pick.films[0], id:'loki', mediaKind:'show' as const, mediaId:84958, title:'Loki' };
  const cover = pickCoverFilms(pick);
  const guide = { ...pick, slug:'after-loki', title:'After Loki', subjectShowId:84958, subjectShowTitle:'Loki',
    publishedAt:'2026-11-01T12:00:00Z', films:cover };
  const older = { ...guide, slug:'loki-origins', title:'Loki origins', publishedAt:'2026-10-01T12:00:00Z' };
  const roundup = { ...pick, slug:'time-travel', title:'Time travel', films:[...cover,loki],
    subjectMovieId:84958, publishedAt:'2026-12-01T12:00:00Z' };
  const posts = [older, roundup, guide];
  const live = titleLinksFromIndex('shows', {items: posts.map(post => ({
    showIds:[84958,84958], post:{...post, films:cover}
  }))});
  for (const links of [guideLinksFor(posts), live]) {
    assert.deepEqual(linksForPath(links,'/shows/84958').map(link=>link.label),
      [guide.title,older.title,roundup.title]);
    assert.deepEqual(linksForPath(links,'/shows/348'),[]);
  }
  assert.deepEqual(linksForPath(live,'/movies/84958'),[]);
  assert.throws(()=>titleLinksFromIndex('shows',{items:[{movieIds:[84958],post:guide}]}));
  assert.throws(()=>titleLinksFromIndex('shows',{items:[{showIds:[0],post:guide}]}));
  const doc = new JSDOM(renderToStaticMarkup(<PickArticle pick={guide}/>)).window.document;
  assert.equal(doc.querySelector('.fx-pick-close a[href="/shows/84958"]')?.textContent, 'Back to Loki');
});

test('an open challenge links to its app page, with an install option and no stale invitation', () => {
  const challenge = {id:'ac040000-0000-4000-a000-000000000001', rewardPipKey:'redCarpet2026',
    challengeEndsAt:'2099-01-01T00:00:00Z', joinDescription:'Watch four films for Red Carpet Pip.'};
  const render = (link?: typeof challenge) =>
    new JSDOM(renderToStaticMarkup(<PickArticle pick={{...pick, challenge:link}}/>)).window.document;
  const invitation = render(challenge).querySelector('aside[aria-label="Watch challenge"]')!;
  assert.ok(invitation.textContent?.includes(challenge.joinDescription));
  assert.ok(invitation.querySelector(`a[href="flixie:///flixie-lists/${challenge.id}"]`));
  assert.ok(invitation.querySelector('a[href="/download"]'));
  assert.ok(invitation.querySelector('img[src="/pip-red-carpet-2026.png"]'));
  for (const link of [undefined, {...challenge,id:'../../settings'}, {...challenge,challengeEndsAt:'2000-01-01'}])
    assert.equal(render(link).querySelector('.fx-pick-challenge'), null);
});
