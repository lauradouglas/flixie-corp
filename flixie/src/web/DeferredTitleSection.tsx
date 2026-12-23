import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Loading } from './components';

// Keep hash targets in the document until the real sections take their place.
// A jump link or a browser without observers must still load the section.
export function useTitleSection(id: 'title-photos' | 'title-reviews', scope: string, enabled = true, preview?: RefObject<HTMLElement>) {
  const placeholder = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState<string>();
  const ready = enabled && (visible === scope || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const node = placeholder.current;
    if (!node || !enabled || ready) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(scope);
    }, { rootMargin: '160px 0px' });
    const reveal = () => {
      if (window.location.hash === '#' + id) {
        node.scrollIntoView();
        setVisible(scope);
      }
    };
    observer.observe(node);
    if (preview?.current) observer.observe(preview.current);
    window.addEventListener('hashchange', reveal);
    reveal();
    return () => { observer.disconnect(); window.removeEventListener('hashchange', reveal); };
  }, [id, scope, enabled, ready, preview]);
  return { placeholder, ready };
}

export function DeferredTitleSection({id, children}: {
  id: 'title-photos'; children: ReactNode;
}) {
  const {placeholder, ready} = useTitleSection(id, id);
  if (ready) return children;
  return <section ref={placeholder} id={id} className="fx-title-section">
    <h2>Photos & artwork</h2>
    <Loading layout="photos" label="Loading photos…"/>
  </section>;
}
