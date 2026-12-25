import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import {act} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import PicksPage, {PicksHomeCarousel, PicksHomeSection, PickArticle, PickCard} from '../src/editorial/PicksPage';
import PublicBrowseHeader from '../src/web/PublicBrowseHeader';
import {flixiePicks,pickPath,pickPosterPath,pickCoverFilms} from '../src/editorial/flixiePicks';
import {guideLinksFor} from '../src/editorial/guideLinks';
import {pageFromPath} from '../src/site';
import {safeNext} from '../src/web/routing';
import {renderHead} from '../src/seo';

const pick=flixiePicks[0];
test('published guides link from their featured titles and related reading only while published', () => {
  const january = {...pick, slug: 'january-2027-movie-release-dates-uk-us',
    films: [{...pick.films[0], mediaId: 621304, mediaKind: 'movie' as const}]};
  const avengers = {...pick, slug: 'what-to-watch-before-avengers-doomsday',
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
