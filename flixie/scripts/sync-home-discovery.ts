// Public discovery metadata only. Build-time TV refresh never changes the film shelf.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {discoveryFilms} from '../src/web/publicDiscovery';
import {keepSavedTV} from './lib/saved-tv';
const base=(process.env.FLIXIE_CATALOG_API_URL??'https://flixie-api-fmcehvaecwdheccm.northeurope-01.azurewebsites.net').replace(/\/$/,'');
const origin=new URL(base);
if(origin.username||origin.password||(origin.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(origin.hostname)))throw Error('Use public HTTPS or the local backend.');
const showsOnly=process.argv.includes('--shows-only');
// Builds share one generated chart between the browser and server bundles.
// Only an explicit discovery refresh should edit the checked-in fallback.
const source = 'src/catalog/discovery.json';
const forBuild = process.argv.includes('--for-build');
const output = forBuild ? '.generated/discovery.json' : source;
const saved = await readFile(source, 'utf8');
const previous = JSON.parse(saved);
if(!Array.isArray(previous.movies)||!Array.isArray(previous.shows))throw Error('The saved public discovery snapshot is invalid.');
const kinds:('movie'|'show')[]=showsOnly?['show']:['movie','show'];
const feeds=new Map(await Promise.all(kinds.map(async kind=>{
  const response=await fetch(base+(kind==='movie'?'/movies/popular?region=GB':'/trending/show/week'),{credentials:'omit',headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});
  if(keepSavedTV(response.status, showsOnly, previous)) {
    console.warn(`Weekly TV endpoint returned 404. Keeping the saved TV selection dated ${previous.showsUpdatedAt}.`);
    return [kind, null] as const;
  }
  if(!response.ok)throw Error(`Public ${kind} discovery: ${response.status}`);
  const titles=discoveryFilms(await response.json(),kind).map(({id,title,posterPath,releaseDate})=>({id,title,posterPath,releaseDate}));
  if(!titles.length)throw Error('Retain the previous snapshot when a public feed is empty.');
  return [kind,titles] as const;
})));
if (forBuild) await mkdir('.generated', {recursive: true});
if (feeds.get('show') === null) {
  // Replace a previous build's chart without changing the saved chart's date.
  if (forBuild) await writeFile(output, saved);
  process.exit(0);
}
const today=new Date().toISOString().slice(0,10);
await writeFile(output,JSON.stringify({updatedAt:showsOnly?previous.updatedAt:today,region:'GB',
  movies:feeds.get('movie')??previous.movies,showsUpdatedAt:today,showsSource:'weekly-trending',shows:feeds.get('show')},null,2)+'\n');
console.log(`Saved ${feeds.get('show')!.length} weekly trending shows${showsOnly?'; existing film selections retained':''}.`);
