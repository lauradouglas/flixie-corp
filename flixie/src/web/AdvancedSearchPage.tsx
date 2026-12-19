import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, Search, Users } from 'lucide-react';
import { useSession } from './auth';
import { Empty, ErrorState, Link, Loading, Poster, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { PersonImage } from './PersonPage';
import { validPersonId } from './personDetails';
import { titlePath } from './routing';
import { sharedTitles } from './sharedTitles';
import type { SearchTalent } from './catalogueSearch';
import type { MediaKind } from './models';
import './advanced-search.css';

type Pair = [SearchTalent | null, SearchTalent | null];
type Filter = 'all' | MediaKind;
function restoredSearch(): { pair: Pair; filter: Filter; searched: boolean; scroll: number } {
  const saved = typeof window !== 'undefined' ? window.history.state?.fxAdvancedSearch : null;
  const person = (value: unknown): value is SearchTalent => !!value && typeof value === 'object' &&
    validPersonId((value as SearchTalent).id) && typeof (value as SearchTalent).name === 'string' &&
    typeof (value as SearchTalent).portrait === 'string';
  const pair: Pair = [person(saved?.pair?.[0]) ? saved.pair[0] : null, person(saved?.pair?.[1]) ? saved.pair[1] : null];
  if (pair[0]?.id === pair[1]?.id) pair[1] = null;
  return { pair, filter: ['movie', 'show'].includes(saved?.filter) ? saved.filter : 'all',
    searched: saved?.searched === true && !!pair[0] && !!pair[1], scroll: Number.isFinite(saved?.scroll) ? saved.scroll : 0 };
}

export function PersonPicker({ selected, excludedId, onSelect, onClose }: {
  selected: SearchTalent | null; excludedId?: number; onSelect: (person: SearchTalent) => void; onClose: () => void;
}) {
  const { api } = useSession();
  const queryInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(''), [term, setTerm] = useState(''), [page, setPage] = useState(1);
  useEffect(() => { queryInput.current?.focus(); }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(query.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [query]);
  const result = useLoad(`person-picker:${term}:${page}`, signal => term
    ? api.searchCatalogue(term, 'person', page, signal) : Promise.resolve({ items: [], page: 1, totalPages: 1 }));
  const people = result.data?.items.filter((item): item is SearchTalent => item.kind === 'person' && item.id !== excludedId) ?? [];
  const waiting = query.trim() !== term;
  return <Sheet title="Choose a person" presentation="modal" className="fx-person-picker" onClose={onClose}
    description="Search actors, directors and other filmmakers.">
    <div className="fx-person-picker-body">
      <form className="fx-person-picker-search" onSubmit={event => { event.preventDefault(); setTerm(query.trim()); setPage(1); }}>
        <label htmlFor="fx-person-query">Person’s name</label>
        <div><input ref={queryInput} id="fx-person-query" type="search" value={query} placeholder="Search for a person"
          onChange={event => { setQuery(event.target.value); setPage(1); }} /><button type="submit" className="fx-button" aria-label="Search people"><Search size={20} aria-hidden="true" /></button></div>
      </form>
      {!query.trim() ? <p className="fx-muted">Try Robert Pattinson or Christopher Nolan.</p>
        : waiting || result.loading ? <Loading label="Searching people…" />
        : result.error ? <ErrorState message={result.error} retry={result.retry} />
        : people.length ? <ul className="fx-person-picker-list">{people.map(person => <li key={person.id}>
          <button type="button" aria-pressed={selected?.id === person.id} onClick={() => onSelect(person)}>
            <span className="fx-pair-portrait" aria-hidden="true">{person.portrait ? <PersonImage key={person.portrait} path={person.portrait} alt="" /> : <Users size={24} />}</span>
            <span><strong>{person.name}</strong><small>{person.department || 'Person'}</small>
              {person.knownFor.length > 0 && <small>Known for {person.knownFor.join(', ')}</small>}</span>
            <Plus size={20} aria-hidden="true" />
          </button></li>)}</ul>
        : <Empty title="No people found">Try another name or check the spelling.</Empty>}
      {!waiting && !result.loading && !result.error && result.data && result.data.totalPages > 1 && <nav className="fx-search-pagination" aria-label="People result pages">
        <button className="fx-button" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Previous</button>
        <span>Page {page} of {result.data.totalPages}</span>
        <button className="fx-button" disabled={page >= result.data.totalPages} onClick={() => setPage(n => n + 1)}>Next</button>
      </nav>}
    </div>
  </Sheet>;
}

export default function AdvancedSearchPage() {
  const { api } = useSession();
  const [initial] = useState(restoredSearch);
  const [pair, setPair] = useState<Pair>(initial.pair), [filter, setFilter] = useState<Filter>(initial.filter);
  const [searched, setSearched] = useState(initial.searched), [picker, setPicker] = useState<0 | 1 | null>(null);
  const [example, setExample] = useState({ loading: false, error: '' });
  const exampleRequest = useRef<AbortController | null>(null), restoreScroll = useRef(initial.scroll);
  useEffect(() => () => exampleRequest.current?.abort(), []);
  const ready = !!pair[0] && !!pair[1] && pair[0].id !== pair[1].id;
  const key = searched && ready ? `${pair[0]!.id}:${pair[1]!.id}` : '';
  const result = useLoad(`shared-titles:${key}`, async signal => {
    if (!key) return [];
    const [first, second] = await Promise.all([api.personCredits(pair[0]!.id, signal), api.personCredits(pair[1]!.id, signal)]);
    return sharedTitles(first, second);
  });
  const persist = () => {
    if (new URLSearchParams(window.location.search).get('advanced') !== '1') return;
    window.history.replaceState({ ...window.history.state, fxAdvancedSearch: { pair, filter, searched, scroll: window.scrollY } }, '');
  };
  useEffect(() => {
    // Bound history writes during scrolling; save synchronously before a title link leaves.
    let timer: number | undefined;
    const onScroll = () => { timer ??= window.setTimeout(() => { timer = undefined; persist(); }, 500); };
    persist(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); window.clearTimeout(timer); };
  }, [pair, filter, searched]);
  useEffect(() => {
    if (!result.loading && restoreScroll.current) {
      window.scrollTo({ top: restoreScroll.current, behavior: 'instant' }); restoreScroll.current = 0;
    }
  }, [result.loading]);
  const select = (person: SearchTalent) => {
    if (picker === null || pair[picker === 0 ? 1 : 0]?.id === person.id) return;
    exampleRequest.current?.abort(); setExample({ loading: false, error: '' });
    setPair(current => picker === 0 ? [person, current[1]] : [current[0], person]); setPicker(null);
  };
  const tryExample = async () => {
    exampleRequest.current?.abort(); const controller = new AbortController(); exampleRequest.current = controller;
    setExample({ loading: true, error: '' });
    try {
      const names = ['Robert Pattinson', 'Christopher Nolan'];
      const pages = await Promise.all(names.map(name => api.searchCatalogue(name, 'person', 1, controller.signal)));
      const people = pages.map((page, index) => page.items.find((item): item is SearchTalent => item.kind === 'person' && item.name.toLowerCase() === names[index].toLowerCase()));
      if (controller.signal.aborted) return;
      if (!people[0] || !people[1] || people[0].id === people[1].id) throw new Error('The example pair could not be found. Search for each person instead.');
      setPair([people[0], people[1]]); setFilter('all'); setSearched(true); setExample({ loading: false, error: '' });
    } catch (error) { if (!controller.signal.aborted) setExample({ loading: false, error: errorMessage(error) }); }
  };
  const titles = result.data ?? [], visible = titles.filter(title => filter === 'all' || title.kind === filter);
  return <div className="fx-advanced-search" onClickCapture={event => {
    if ((event.target as Element).closest('a')) persist();
  }}>
    <Link to="/app/search" className="fx-advanced-back"><ArrowLeft size={18} aria-hidden="true" />Back to Search</Link>
    <div className="fx-welcome"><div><h1>Who worked together?</h1><p>Choose two people to find the films and shows they have in common.</p></div></div>
    <div className="fx-pair-form">
      <div className="fx-pair-fields">{pair.map((person, index) => <button key={index} type="button" className="fx-pair-choice"
        onClick={() => { exampleRequest.current?.abort(); setExample({ loading: false, error: '' }); setPicker(index as 0 | 1); }}>
        <span className="fx-pair-portrait" aria-hidden="true">{person?.portrait ? <PersonImage key={person.portrait} path={person.portrait} alt="" /> : person ? <Users size={24} /> : <Plus size={24} />}</span>
        <span><small>{index === 0 ? 'First person' : 'Second person'}</small><strong>{person?.name || 'Choose a person'}</strong>
          {person && <small>{person.department || 'Person'} · Change</small>}</span><Search size={19} aria-hidden="true" />
      </button>)}</div>
      <button type="button" className="fx-button fx-primary" disabled={!ready || example.loading || (searched && result.loading)} onClick={() => { setSearched(true); result.retry(); }}>
        <Users size={18} aria-hidden="true" />Find shared titles</button>
      <p className="fx-muted">Actors, directors and behind-the-scenes credits all count.</p>
    </div>
    {!searched && <div className="fx-search-example"><div><h2>Try a familiar collaboration</h2><p>Robert Pattinson &amp; Christopher Nolan</p></div>
      <button type="button" className="fx-button" disabled={example.loading} onClick={() => void tryExample()}>{example.loading ? 'Finding people…' : 'Try this pair'}<ArrowRight size={18} aria-hidden="true" /></button></div>}
    {example.error && <ErrorState message={example.error} retry={() => void tryExample()} />}
    {searched && ready && <section className="fx-shared-results" aria-labelledby="fx-shared-heading">
      <div className="fx-shared-heading"><h2 id="fx-shared-heading">Titles in common</h2>{!result.loading && !result.error && <span role="status">{visible.length} {visible.length === 1 ? 'title' : 'titles'}</span>}</div>
      <div className="fx-search-filters" role="group" aria-label="Shared title type">{(['all', 'movie', 'show'] as const).map(value => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'All' : value === 'movie' ? 'Films' : 'Shows'}</button>)}</div>
      {result.loading ? <Loading label="Finding shared titles…" layout="collection" /> : result.error ? <ErrorState message={result.error} retry={result.retry} />
        : visible.length ? <ul className="fx-shared-list">{visible.map(title => <li key={`${title.kind}:${title.id}`}>
          <Link to={titlePath(title.id, title.kind)} className="fx-shared-title"><Poster film={title} /><div><h3>{title.title}</h3>
            <p className="fx-shared-meta">{title.kind === 'movie' ? 'Film' : 'Show'}{title.releaseDate && ` · ${title.releaseDate.slice(0, 4)}`}</p>
            <dl>{pair.map((person, index) => <div key={person!.id}><dt>{person!.name}</dt><dd>{(index === 0 ? title.firstRoles : title.secondRoles).join(', ')}</dd></div>)}</dl>
          </div><ArrowRight size={20} aria-hidden="true" /></Link>
        </li>)}</ul> : <Empty title={titles.length ? `No shared ${filter === 'movie' ? 'films' : 'shows'}` : 'No titles in common yet'}>
          <span>{titles.length ? 'Their shared work is in another category.' : 'Try another pair of people. Available credits may change as new titles are added.'}</span>{' '}
          <button className="fx-button" onClick={() => titles.length ? setFilter('all') : setPicker(1)}>{titles.length ? 'Show all shared titles' : 'Change people'}</button>
        </Empty>}
      <p className="fx-shared-source fx-muted">Shared cast and crew credits supplied by TMDB.</p>
    </section>}
    {picker !== null && <PersonPicker selected={pair[picker]} excludedId={pair[picker === 0 ? 1 : 0]?.id} onSelect={select} onClose={() => setPicker(null)} />}
  </div>;
}
