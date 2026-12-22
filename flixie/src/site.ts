import { ids } from './catalogData';
import { catalogPages } from "./catalog";
import { personPages } from "./peopleCatalog";
import { featureContent } from "./featureContent";
import {pickPages} from './editorial/flixiePicks';
export const site = {
  origin: "https://www.flixie.co.uk",
  name: "Flixie",
  supportEmail: "flixieadmin@gmail.com",
  iosUrl: "https://apps.apple.com/app/id6779375028",
  androidUrl: "https://play.google.com/store/apps/details?id=com.flixie.app",
  iosLabel: "Download on the App Store",
  androidLabel: "Download on Play Store",
  availability:
    "Download Flixie for iOS on the App Store or for Android on Google Play.",
};

const basePages = {
  pickReader: {path:'/picks-reader',title:'Flixie Picks',description:'Read a Flixie Pick.',label:'Flixie Picks',noindex:true},
  picks: {
    path: '/picks',
    title: 'Flixie Picks | UK Cinema Releases, Film Lists & Guides',
    description: 'Find out what’s coming to UK cinemas, plan a double bill or revisit a favourite with Flixie’s spoiler-free film guides.',
    label: 'Flixie Picks',
  },
  personShare: {
    path: "/person-share",
    title: "People: Biography & Film Credits | Flixie",
    description: "Explore a person's biography, photos and film and TV credits on Flixie.",
    label: "Person", noindex: true,
  },
  catalog: {
    path: "/films",
    title: "Explore Films & TV Shows | Flixie",
    description:
      "Explore films and TV shows, save your next watch and find viewing options with Flixie. Build a watchlist and keep a film diary across web, iOS and Android.",
    label: "Films & TV",
  },
  webApp: {
    path: "/app",
    title: "Your Films & TV | Flixie",
    description:
      "Use your Flixie watchlist, film diary and personal picks in your browser.",
    label: "Use Flixie",
    noindex: true,
  },
  home: {
    path: "/",
    title: "Flixie: Explore Films, TV Shows & Cinema Releases",
    description:
      "Explore popular films and TV shows, find cinema releases in your country, and join Flixie to save a watchlist, keep a film diary and plan with friends.",
    label: "Home",
  },
  welcome: {
    path: "/welcome",
    title: "Meet Flixie: Your Movie & TV Companion",
    description: "See how Flixie helps you find tonight’s film, keep up with shows, remember your film nights and make plans with friends on web, iPhone and Android.",
    label: "Meet Flixie",
  },
  features: {
    path: "/features",
    title: "Flixie Features: Film Picks, TV Tracking & Friends",
    description:
      "Explore Flixie’s film diary, episode and season tracking, watchlists, ratings, recommendations, watch-provider information and movie-night planning.",
    label: "Features",
  },
  diary: {
    path: featureContent.diary.path,
    title: featureContent.diary.title,
    description: featureContent.diary.description,
    label: featureContent.diary.label,
  },
  watchlist: {
    path: featureContent.watchlist.path,
    title: featureContent.watchlist.title,
    description: featureContent.watchlist.description,
    label: featureContent.watchlist.label,
  },
  tvTracker: {
    path: featureContent.tvTracker.path,
    title: featureContent.tvTracker.title,
    description: featureContent.tvTracker.description,
    label: featureContent.tvTracker.label,
  },
  planner: {
    path: featureContent.planner.path,
    title: featureContent.planner.title,
    description: featureContent.planner.description,
    label: featureContent.planner.label,
  },
  recommendations: {
    path: featureContent.recommendations.path,
    title: featureContent.recommendations.title,
    description: featureContent.recommendations.description,
    label: featureContent.recommendations.label,
  },
  reviews: {
    path: featureContent.reviews.path,
    title: featureContent.reviews.title,
    description: featureContent.reviews.description,
    label: featureContent.reviews.label,
  },
  whereToWatch: {
    path: featureContent.whereToWatch.path,
    title: featureContent.whereToWatch.title,
    description: featureContent.whereToWatch.description,
    label: featureContent.whereToWatch.label,
  },
  friends: {
    path: featureContent.friends.path,
    title: featureContent.friends.title,
    description: featureContent.friends.description,
    label: featureContent.friends.label,
  },
  communities: {
    path: featureContent.communities.path,
    title: featureContent.communities.title,
    description: featureContent.communities.description,
    label: featureContent.communities.label,
  },
  faq: {
    path: "/faqs",
    title: "Flixie FAQs: Movie Discovery, Accounts & Support",
    description:
      "Find answers about Flixie watchlists, movie ratings, communities, friends, account settings, privacy and deleting your account.",
    label: "FAQs",
  },
  about: {
    path: "/about",
    title: "About Flixie: Your Movie & TV Companion",
    description:
      "Meet Flixie, your movie and TV companion for personal film picks, episode tracking, watchlists and film nights with friends.",
    label: "About Flixie",
  },
  privacy: {
    path: "/privacy",
    title: "Privacy Policy | Flixie",
    description:
      "Read how Flixie handles account information, optional analytics, social sharing and your choices about privacy and account deletion.",
    label: "Privacy Policy",
  },
  terms: {
    path: "/terms",
    title: "Terms of Use | Flixie",
    description: "Read the Flixie Terms of Use, community rules, reporting, blocking and account responsibilities.",
    label: "Terms of Use",
  },
  contact: {
    path: "/contact",
    title: "Contact Flixie: App Support & Account Help",
    description:
      "Contact Flixie for app support, feedback, bug reports or help deleting your account and associated data.",
    label: "Contact & Support",
  },
  download: {
    path: "/download",
    title: "Download Flixie for iPhone or Android",
    description: "Get Flixie from the App Store or Google Play.",
    label: "Download Flixie",
    noindex: true,
  },
  invite: {
    path: "/invite",
    title: "You’ve Been Invited to Flixie",
    description: "Open your Flixie invitation to discover films with friends.",
    label: "Invitation",
    noindex: true,
  },
  mediaShare: {
    path: "/media-share",
    title: "Films & TV | Flixie",
    description:
      "Open the shared movie or show in Flixie, or download the app for iPhone or Android.",
    label: "Shared title",
    noindex: true,
  },
  notFound: {
    path: "/404",
    title: "Page Not Found | Flixie",
    description:
      "This page could not be found. Discover Flixie or contact support for help.",
    label: "Page not found",
    noindex: true,
  },
} as const;

export const pages = { ...basePages, ...catalogPages, ...personPages, ...pickPages } as typeof basePages &
  typeof catalogPages & typeof personPages & typeof pickPages;
export type PageId = keyof typeof pages;
const catalogueRoutes = new Map<string, PageId>();
for (const id of ids.movie) catalogueRoutes.set(`/movies/${id}`, `title-movie-${id}`);
for (const id of ids.show) catalogueRoutes.set(`/shows/${id}`, `title-show-${id}`);
for (const id of ids.person) catalogueRoutes.set(`/people/${id}`, `person-${id}`);
export const isIndexable = (page: PageId) => !(pages[page] && "noindex" in pages[page]);
export function pageFromPath(pathname: string): PageId {
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (normalized === "/app" || normalized.startsWith("/app/")) return "webApp";
  const known = catalogueRoutes.get(normalized);
  if (known) return known;
  if (/^\/people\/[1-9][0-9]*$/.test(normalized)) return "personShare";
  if (/^\/(movies|shows)\/[1-9][0-9]*$/.test(normalized)) return "mediaShare";
  const knownPage=(Object.keys(pages) as PageId[]).find(key=>pages[key].path===normalized);
  if(knownPage)return knownPage;
  if(/^\/picks\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized))return 'pickReader';
  return 'notFound';
}
