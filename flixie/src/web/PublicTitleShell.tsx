import { initial } from '../catalogData';
import { createContext } from "react";
import { relatedTitles } from '../relatedTitles';
import { TitlePickTeaser } from '../editorial/GuideNavigation';
import { Bookmark, ChevronLeft, Heart, Share2, Star } from 'lucide-react';
import { Loading } from './Loading';
import { saveSignupHref } from './signupJourney';
import { catalogTitles, catalogPath, type CatalogTitle } from "../catalog";
import { film } from "./models";
import { Poster } from "./components";
import { GuestTitleActions, TitleAppLink, TitleArtwork, TitleMetadata } from './TitlePresentation';
import CommunityRating from './CommunityRating';
import {ProviderOverviewLoading} from './ProviderOverviewLoading';
import {publishedFilmCredits} from '../peopleCatalog';
import {TitleCredits} from './TitleCredits';
import PublicBrowseHeader from './PublicBrowseHeader';
import DownloadPrompt from "./DownloadPrompt";
import Footer from "../components/Footer";
export const InitialTitle = createContext<CatalogTitle | undefined>(undefined);

/** Reserve both mobile action rows without guessing the visitor's saved state. */
function InitialFilmActions({title}: {title:CatalogTitle}) {
  const path = catalogPath(title);
  const signIn = '/app/sign-in?next='+encodeURIComponent(path);
  return <div className="fx-film-controls fx-film-initial">
    <div className="fx-film-pair">
      <a className="fx-button fx-title-rate" href={signIn}>
        <Star size={21} fill="currentColor" aria-hidden="true"/>Log &amp; rate
      </a>
      <a className="fx-button fx-title-watchlist" href={saveSignupHref(title,path)} aria-label={`Save ${title.title} to watchlist`}>
        <Bookmark size={20} aria-hidden="true"/>Watchlist
      </a>
    </div>
    <div className="fx-film-more">
      <a className="fx-button fx-title-favourite" href={signIn} aria-label={`Add ${title.title} to favourites`}>
        <Heart size={18} aria-hidden="true"/>Favourite
      </a>
      <button type="button" className="fx-button fx-title-share" disabled aria-label={`Share ${title.title}`}>
        <Share2 size={18} aria-hidden="true"/>Share
      </button>
    </div>
  </div>;
}

function InitialFilmAvailability({path}: {path:string}) {
  return <div className="fx-film-availability fx-film-initial">
    <section className="fx-film-viewing" aria-label="Where to watch" aria-busy="true">
      <div className="fx-provider-overview-heading"><h2>Where to watch</h2></div>
      <Loading layout="providers" label="Checking viewing options…"/>
    </section>
    <TitlePickTeaser path={path} initial/>
  </div>;
}

export function PublicTitleShell({ title }: { title: CatalogTitle }) {
  const value = film(title, title.kind);
  return (
    <>
      <PublicBrowseHeader returnTo={catalogPath(title)}/>
      <main className="fx-public-main">
        <div className="fx-title-view fx-cinematic-title" data-kind={title.kind}>
        <nav className="fx-breadcrumb" aria-label="Breadcrumb">
          <a href="/" className="fx-title-home" aria-label="Home"><ChevronLeft size={22} aria-hidden="true"/><span>Flixie</span></a>
          <span>/</span>
          <a href="/films">Films &amp; TV</a>
          <span>/</span>
          <span>{title.title}</span>
        </nav>
        <div className="fx-film-detail">
          <TitleArtwork film={value}/>
          <Poster film={value} />
          <div className="fx-detail-body">
            <div className="fx-detail-heading">
            <h1>{title.title}</h1>
            <TitleMetadata film={value} />
            {title.tagline && <p className="fx-tagline">{title.tagline}</p>}
            </div>
            <div className="fx-detail-lower">
            {title.kind === 'movie' && <InitialFilmActions title={title}/>}
            <GuestTitleActions film={value}/><TitleAppLink/>
            {title.kind === 'movie' && <InitialFilmAvailability path={catalogPath(title)}/>}
            <section className="fx-title-about"><h2>About {title.kind === 'movie' ? 'the film' : 'the show'}</h2><p className="fx-synopsis">{title.overview}</p></section>
            <TitleCredits published={title.linkedCredits ?? publishedFilmCredits(title)}/>
            <CommunityRating film={value} compactOnMobile pending/>
            </div>
          </div>
        </div>
        </div>
        <div className="fx-cinematic-content fx-initial-viewing">
          <div className="fx-cinematic-watch">
            <ProviderOverviewLoading film={value}/>
            <TitlePickTeaser path={catalogPath(title)} initial/>
          </div>
        </div>
        <DownloadPrompt />
        <section className="fx-related">
          <h2>Keep exploring</h2>
          <div className="fx-film-shelf">
            {(initial.related ?? relatedTitles(title, catalogTitles))
              .map((t) => (
                <a key={catalogPath(t)} href={catalogPath(t)}>
                  <Poster film={t} />
                  <span className="fx-film-title">{t.title}</span>
                </a>
              ))}
          </div>
        </section>
        <p className="fx-small fx-muted">
          Film and TV metadata supplied by TMDB. Flixie helps you discover and
          track titles; viewing takes place through your own services.
        </p>
      </main>
      <Footer year={new Date().getFullYear()} compact />
    </>
  );
}
