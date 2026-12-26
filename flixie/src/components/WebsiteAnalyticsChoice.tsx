import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChartNoAxesColumn, ChevronRight } from 'lucide-react';
import { websiteAnalytics, type AnalyticsChoice, type PageAuth } from '../websiteAnalytics';
import type { PageId } from '../site';
import { signupJourney } from '../web/signupJourney';

// Keep the initial choice in the page during mobile signup and discovery.
// The footer can still reopen it from any scroll position.
export const AnalyticsPlacement = createContext<((node: HTMLDivElement | null) => void) | null>(null);
export function AnalyticsSpace() {
  const register = useContext(AnalyticsPlacement);
  return register ? <div className="fx-analytics-space" ref={register}/> : null;
}

type Props = { inline?: HTMLElement | null; page?: PageId; sidebar?: HTMLElement | null; authenticated?: PageAuth; pathname?: string };

export default function WebsiteAnalyticsChoice({ page, sidebar, authenticated, pathname, inline }: Props) {
  const [choice, setChoice] = useState<AnalyticsChoice | null>(null);
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const placement = reviewing ? null : inline;
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const id = useId();

  useEffect(() => {
    const analytics = websiteAnalytics();
    setChoice(analytics.choice);
    setOpen(analytics.choice === 'unknown');
    const click = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (anchor) analytics.storeClicked(anchor.href);
    };
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, []);

  useEffect(() => {
    // Catalogue pages report their own view when their public data arrives.
    if (page) void websiteAnalytics().start(page, pathname, authenticated);
  }, [page, pathname, authenticated]);

  useEffect(() => {
    const element = panel.current;
    if (!open || !element) { setHeight(0); return; }
    if (reviewing) element.focus({ preventScroll: true });
    if (placement) return;
    const measure = () => setHeight(Math.ceil(element.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open, placement, reviewing]);

  function review(button: HTMLButtonElement) {
    opener.current = button;
    setReviewing(true);
    setOpen(true);
    panel.current?.focus({ preventScroll: true });
  }

  function choose(next: 'accepted' | 'declined') {
    if (next === 'declined') signupJourney().stopMeasuring();
    void websiteAnalytics().choose(next);
    setChoice(next);
    setOpen(false);
    setReviewing(false);
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }

  const disclosure = <p>
    With your permission, PostHog records visits, the titles, names and IDs of films, shows and people you view,
    and whether you’re signed in. We measure campaign links, store clicks, signups, search use, suggestions,
    saves and first film logs. We count film action taps, viewing options opened and country changes.
    We never send your search text, chosen country, ratings or notes.{' '}
    <a href="/privacy#website-analytics">Privacy policy</a>
  </p>;
  const banner = (
    <aside ref={panel} id={id} tabIndex={-1} aria-label="Optional website analytics" className="fx-analytics-panel">
      <div className="fx-analytics-copy">
        <h2>Help improve Flixie?</h2>
        <details>
          <summary>Allow analytics to improve Flixie? <span>Details</span></summary>
          {disclosure}
        </details>
        {disclosure}
      </div>
      <div className="fx-analytics-actions">
        <button type="button" onClick={() => choose('declined')}>No thanks</button>
        <button type="button" onClick={() => choose('accepted')}>Allow analytics</button>
      </div>
    </aside>
  );
  const status = choice === 'accepted' ? 'On' : choice === 'declined' ? 'Off' : 'Choose';
  return <>
    {sidebar && createPortal(
      <button className="fx-analytics-sidebar" type="button" aria-expanded={open}
        aria-controls={open ? id : undefined} onClick={event => review(event.currentTarget)}>
        <ChartNoAxesColumn size={18} aria-hidden="true" />
        Analytics
        <span role="status">{status}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>, sidebar
    )}
    <div className="fx-analytics-settings" data-sidebar={Boolean(sidebar)}>
      <button type="button" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={event => review(event.currentTarget)}>Analytics choices</button>
      {choice && choice !== 'unknown' && <span role="status">Analytics {choice === 'accepted' ? 'allowed' : 'off'}</span>}
    </div>
    {open && (placement ? createPortal(banner, placement) : <>
      {banner}
      <div aria-hidden="true" style={{ height: height + 32, flexShrink: 0 }} />
    </>)}
  </>;
}
