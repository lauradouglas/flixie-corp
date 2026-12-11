import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {act} from 'react';
import PublicBrowseHeader from '../src/web/PublicBrowseHeader';

test('public film, show and person headers expose Home, working guest search and account continuation before hydration',()=>{
 for(const path of ['/movies/348','/shows/15621','/people/5090']){
  const {document}=new JSDOM(renderToStaticMarkup(<PublicBrowseHeader returnTo={path}/>)).window;
  assert.equal(document.querySelector('.fx-public-home')?.getAttribute('href'),'/');
  const form=document.querySelector('form[role=search]');
  assert.equal(form?.getAttribute('action'),'/app/search');
  assert.equal(form?.getAttribute('method'),'get');
  const input=form?.querySelector('input');
  assert.equal(input?.getAttribute('name'),'q');
  assert.equal(input?.getAttribute('aria-label'),'Search films, shows and people');
  assert.equal(document.querySelectorAll('input[type=search]').length,1);
  assert.equal(document.querySelector('.fx-public-use-app')?.getAttribute('href'),'/download');
  for(const href of ['/','/films','/features','/about','/contact'])assert(document.querySelector(`.fx-public-menu-panel a[href="${href}"]`));
  assert(document.querySelector('button[aria-controls="fx-public-search"]'));
  for(const mode of ['sign-in','join']){
   const link=document.querySelector(`a[href^="/app/${mode}"]`)!;
   assert.equal(new URL(link.getAttribute('href')!,'https://www.flixie.co.uk').searchParams.get('next'),path);
  }
  assert(!document.body.textContent?.includes('Your movie & TV companion'));
 }
});
test('auth-page headers identify the active account route and retain the original destination',()=>{
 const {document}=new JSDOM(renderToStaticMarkup(<PublicBrowseHeader returnTo="/people/5090" query="Alien" onQueryChange={()=>{}} authPage="join"/>)).window;
 assert.equal(document.querySelector('input')?.getAttribute('value'),'Alien');
 assert.equal(document.querySelector('a[aria-current=page]')?.textContent,'Start my watchlist');
 assert.equal(document.querySelectorAll('a[aria-current=page]').length,1);
});

test('the public navbar exposes browsing destinations and marks the current section for title, search and article routes',()=>{
 for(const [path,href] of [
  ['/','/'],['/films','/films'],['/movies/348','/films'],['/shows/15621','/films'],['/people/5090','/films'],
  ['/app/search?q=Alien','/films'],['/picks','/picks'],['/picks/december-2026-uk-cinema-picks#titles','/picks'],
 ]){
  const dom=new JSDOM(renderToStaticMarkup(<PublicBrowseHeader returnTo={path}/>));
  const nav=dom.window.document.querySelector('nav[aria-label="Main navigation"]');
  assert(nav,'Browse links must be present before hydration');
  assert.deepEqual([...nav.querySelectorAll('a')].map(link=>[link.textContent,link.getAttribute('href')]),[['Home','/'],['Films & TV','/films'],['Flixie Picks','/picks']]);
  assert.equal(nav.querySelectorAll('[aria-current=page]').length,1);
  assert.equal(nav.querySelector('[aria-current=page]')?.getAttribute('href'),href);
  assert.equal(dom.window.document.querySelector('.fx-public-menu-panel [aria-current=page]')?.getAttribute('href'),href);
  dom.window.close();
 }
 const dom=new JSDOM(renderToStaticMarkup(<PublicBrowseHeader returnTo="/features"/>));
 assert.equal(dom.window.document.querySelectorAll('.fx-public-nav [aria-current=page]').length,0,'Other pages must not claim to be Home');
 dom.window.close();
});

test('public search keeps the submitted query and restores focus when closed with Escape',async()=>{
 const dom=new JSDOM('<div id="header-test"></div>',{url:'https://www.flixie.co.uk/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=await import('react-dom/client');
 const root=createRoot(dom.window.document.getElementById('header-test')!);
 let submitted='';
 try{
  await act(async()=>root.render(<PublicBrowseHeader returnTo="/" query="Alien" onQueryChange={()=>{}} onSearch={event=>{event.preventDefault();submitted=String(new dom.window.FormData(event.currentTarget).get('q'));}}/>));
  const toggle=dom.window.document.querySelector<HTMLButtonElement>('.fx-public-search-toggle')!;
  await act(async()=>toggle.click());
  const input=dom.window.document.querySelector<HTMLInputElement>('input[type=search]')!;
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert.equal(dom.window.document.activeElement,input);
  await act(async()=>input.form!.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(submitted,'Alien');
  await act(async()=>input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(dom.window.document.activeElement,toggle);
 }finally{await act(async()=>root.unmount());dom.window.close();}
});
