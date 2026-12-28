import { useRef, useState } from 'react';
import {
  ArrowUpRight, ChevronLeft, ChevronRight, Clapperboard, Compass,
  Download, Maximize2, Users, X,
} from 'lucide-react';
import { featureContent, type FeaturePageId } from '../featureContent';
import { featureVisuals } from '../featureVisuals';

const groups = [
  { heading: 'Discover', Icon: Compass, features: ['recommendations', 'watchlist', 'whereToWatch'] },
  { heading: 'Keep track', Icon: Clapperboard, features: ['tvTracker', 'diary', 'reviews'] },
  { heading: 'With friends', Icon: Users, features: ['planner', 'friends', 'communities'] },
] satisfies { heading: string; Icon: typeof Compass; features: FeaturePageId[] }[];

const summaries: Record<FeaturePageId, string> = {
  recommendations: 'Get picks for your mood and schedule.',
  watchlist: 'Save films and shows for later.',
  whereToWatch: 'Compare streaming, rental and purchase.',
  tvTracker: 'See which episode comes next.',
  diary: 'Keep dates, rewatches and notes.',
  reviews: 'Rate out of ten and write a review.',
  planner: 'Invite friends, vote and set a time.',
  friends: 'Compare scores and recommendations.',
  communities: 'Talk to fans of your favourite genres.',
};

const tour = groups.flatMap(group => group.features);

function AppPreviews() {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const page = tour[index];
  const { label } = featureContent[page];
  const { src, width, height, alt, caption } = featureVisuals[page];

  function move(direction: number) {
    setIndex(current => (current + direction + tour.length) % tour.length);
  }

  function openPreview() {
    const viewer = dialog.current;
    if (!viewer) return;
    viewer.showModal();
    viewer.scrollTop = 0;
  }

  return <>
    <figure className="tour-previews" aria-label="App previews" onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }}>
      <div className="tour-art">
        <div className="tour-posters">
          <img src="/images/grand-budapest-hotel.jpg" width="185" height="278" alt="" />
          <img src="/picks/posters/perfect-blue.jpg" width="265" height="375" alt="" />
        </div>
        <button type="button" className="tour-phone" aria-label={`Enlarge ${label} screenshot`} aria-haspopup="dialog"
          onPointerDown={event => {
            if (!event.isPrimary) return;
            swiped.current = false;
            start.current = { x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerCancel={() => { start.current = null; }}
          onPointerUp={event => {
            if (!event.isPrimary || !start.current) return;
            const dx = event.clientX - start.current.x;
            const dy = event.clientY - start.current.y;
            start.current = null;
            if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) {
              swiped.current = true;
              move(dx < 0 ? 1 : -1);
            }
          }}
          onClick={event => {
            // Pointer swipes also generate a click. Keyboard activation always opens the preview.
            if (!swiped.current || event.detail === 0) openPreview();
          }}>
          <img key={page} src={src} width={width} height={height} alt={alt} draggable={false} fetchPriority="high" />
        </button>
        <div className="tour-posters">
          <img src="/images/severance.jpg" width="185" height="278" alt="" />
          <img src="/picks/posters/aftersun.jpg" width="500" height="741" alt="" />
        </div>
      </div>
      <figcaption>
        <button type="button" className="tour-arrow" aria-label="Previous app preview" onClick={() => move(-1)}>
          <ChevronLeft size={21} aria-hidden="true" />
        </button>
        <button type="button" className="tour-label" aria-haspopup="dialog" onClick={openPreview}>
          <span aria-live="polite" aria-atomic="true">
            <span className="sr-only">{index + 1} of {tour.length}. </span>{label}
          </span>
          <Maximize2 size={15} aria-hidden="true" />
        </button>
        <button type="button" className="tour-arrow" aria-label="Next app preview" onClick={() => move(1)}>
          <ChevronRight size={21} aria-hidden="true" />
        </button>
      </figcaption>
    </figure>
    <dialog className="tour-dialog" ref={dialog} aria-labelledby="tour-title" onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div>
        <header>
          <h2 id="tour-title">{label}</h2>
          <button type="button" className="tour-arrow" aria-label="Close screenshot" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <img src={src} width={width} height={height} alt={alt} />
        <p>{caption}</p>
      </div>
    </dialog>
  </>;
}

function UseOnWeb() {
  return <a className="tour-web" href="/app">Use on the web <ArrowUpRight size={18} aria-hidden="true" /></a>;
}

export default function FeaturesView() {
  return <div className="feature-tour">
    <section className="tour-hero">
      <div className="tour-intro">
        <h1>Your movie &amp; TV <span>companion.</span></h1>
        <p>Find a film for tonight, keep your place in a series and plan your next movie night with friends.</p>
        <div className="tour-actions">
          <a className="feature-primary" href="#download"><Download size={19} aria-hidden="true" />Get Flixie</a>
          <UseOnWeb />
        </div>
      </div>
      <AppPreviews />
    </section>
    <nav className="tour-directory" aria-label="All features">
      {groups.map(({ heading, Icon, features }) => <section key={heading}>
        <h2><Icon size={26} aria-hidden="true" />{heading}</h2>
        {features.map(key => <a key={key} href={featureContent[key].path}>
          <div><strong>{featureContent[key].label}</strong><p>{summaries[key]}</p></div>
          <ArrowUpRight size={19} aria-hidden="true" />
        </a>)}
      </section>)}
    </nav>
    <section className="tour-solo">
      <img src="/images/pip-cosy-movie-night.png" width="304" height="320" alt="Pip with popcorn" loading="lazy" />
      <div>
        <h2>Just you tonight?</h2>
        <p>Start a watchlist, log films and track shows on your own. Invite friends whenever you like.</p>
      </div>
      <UseOnWeb />
    </section>
    <p className="tour-note">App previews show fictional activity and example availability. Flixie does not stream films or TV episodes. Watch through your chosen service or at the cinema.</p>
  </div>;
}
