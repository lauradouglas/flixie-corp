import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Loading } from './components';

// Keep hash targets in the document until the real sections take their place.
// A jump link or a browser without observers must still load the section.
export function DeferredTitleSection({id, children}: {
  id: 'title-photos' | 'title-reviews'; children: ReactNode;
}) {
  const placeholder = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const node = placeholder.current;
    if (!node || ready) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setReady(true);
    }, { rootMargin: '160px 0px' });
    const reveal = () => {
      if (window.location.hash === '#' + id) {
        node.scrollIntoView();
        setReady(true);
      }
    };
    observer.observe(node);
    window.addEventListener('hashchange', reveal);
    reveal();
    return () => { observer.disconnect(); window.removeEventListener('hashchange', reveal); };
  }, [id, ready]);
  if (ready) return children;
  const photos = id === 'title-photos';
  return <section ref={placeholder} id={id} className={photos ? 'fx-title-section' : 'fx-title-reviews'}>
    <h2>{photos ? 'Photos & artwork' : 'Around Flixie'}</h2>
    <Loading layout={photos ? 'photos' : 'activity'} label={photos ? 'Loading photos…' : 'Loading public reviews…'}/>
  </section>;
}
