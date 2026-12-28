import type {LinkedCredits, LinkedPerson} from '../peopleCatalog';
import {Link} from './components';
import {personPath} from './routing';

function Names({people}: {people: LinkedPerson[]}) {
  return people.map((person, index) => <span key={person.id}>
    {index > 0 && ', '}<Link to={personPath(person.id)} className="fx-person-name">{person.name}</Link>
  </span>);
}

/** Keep published links available while loading the fuller live credits. */
export function TitleCredits({published, live}: {published?: LinkedCredits; live?: LinkedCredits}) {
  const directors = live?.directors ?? published?.directors ?? [];
  const cast = live?.cast.slice(0, 3) ?? [];
  for (const person of published?.cast ?? []) {
    if (!cast.some(member => member.id === person.id)) cast.push(person);
  }
  if (!directors.length && !cast.length) return null;
  return <div className="fx-director">
    {directors.length > 0 && <>Directed by <Names people={directors}/><br/></>}
    {cast.length > 0 && <>With <Names people={cast}/></>}
  </div>;
}
