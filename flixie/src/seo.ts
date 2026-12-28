import { catalogTitle, catalogPath } from "./catalog";
import { catalogPerson } from "./peopleCatalog";
import { imageUrl } from "./web/models";
import { featureContent, isFeaturePage } from "./featureContent";
import { isIndexable, pages, site, type PageId } from "./site";
import {flixiePicks, pickForPath, pickPath, pickPosterPath, pickMediaPath, pickMediaKind, pickSubject, isPickPage} from './editorial/flixiePicks';

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
export function renderHead(page: PageId) {
  // In-app navigation can reach an indexed page whose snapshot belongs to
  // another document. Keep its canonical URL while live metadata resolves.
  const [, kind, id] = page.split('-');
  const metadata = pages[page] ?? (page.startsWith('person-')
    ? {...pages.personShare, path: '/people/' + kind}
    : {...pages.mediaShare, path: (kind === 'movie' ? '/movies/' : '/shows/') + id});
  const title = catalogTitle(page);
  const person = catalogPerson(page)?.person;
  const pick = pickForPath(metadata.path);
  const url = site.origin + metadata.path;
  const image = site.origin + "/og/flixie-companion.png";
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": site.origin + "/#organization",
      name: site.name,
      url: site.origin + "/",
      logo: site.origin + "/flixie-icon.png",
      sameAs: ["https://www.instagram.com/flixie_co/"],
    },
    {
      "@type": "WebSite",
      "@id": site.origin + "/#website",
      name: site.name,
      url: site.origin + "/",
      inLanguage: "en-GB",
      publisher: { "@id": site.origin + "/#organization" },
    },
    {
      "@type": "SoftwareApplication",
      "@id": site.origin + "/#app",
      name: site.name,
      url: site.origin + "/",
      applicationCategory: "EntertainmentApplication",
      operatingSystem: "iOS, Android",
      description:
        "Your movie and TV companion: find tonight’s film, keep up with your shows, track your viewing and plan film nights.",
      installUrl: [site.iosUrl, site.androidUrl],
      featureList: [
        "Personal film picks for mood, time and services",
        "Solo, friend and group film choices",
        "Film diary and rewatches",
        "TV episode and season tracking",
        "Movie and TV watchlists",
        "Personal ratings out of 10",
        "Friends’ ratings and recommendation signals",
        "Film and TV genre communities",
        "Movie-night Watch Plans",
        "Watch-provider information",
      ],
    },
    {
      "@type": "WebPage",
      "@id": url + "#webpage",
      url,
      name: metadata.title,
      description: metadata.description,
      isPartOf: { "@id": site.origin + "/#website" },
      about: { "@id": site.origin + "/#app" },
    },
  ];
  if(isPickPage(page)){
    if(pick){
      const subject = pickSubject(pick);
      graph.push({
        '@type':'BlogPosting', '@id':url+'#article', headline:pick.title,
        ...(subject && {about:{
          '@type':subject.type, name:subject.name, url:site.origin+subject.path
        }}),
        description:pick.deck, author:{'@id':site.origin+'/#organization'},
        publisher:{'@id':site.origin+'/#organization'},
        mainEntityOfPage:{'@id':url+'#webpage'}, inLanguage:'en-GB',
        image:pick.films.map(pickPosterPath).filter(Boolean).map(path=>new URL(path,site.origin).href),
        ...(pick.publishedAt?{datePublished:pick.publishedAt}:{}),...(pick.updatedAt?{dateModified:pick.updatedAt}:{}),
      });
      graph.find(entity=>entity['@type']==='WebPage')!.mainEntity={'@id':url+'#article'};
    }else{
      graph.find(entity=>entity['@type']==='WebPage')!['@type']='CollectionPage';
    }
    graph.push({'@type':'ItemList','@id':url+'#picks-list',itemListOrder:'https://schema.org/ItemListUnordered',
      itemListElement:pick?pick.films.map((film,index)=>({'@type':'ListItem',position:index+1,item:{'@type':pickMediaKind(film)==='show'?'TVSeries':'Movie',name:film.title,url:site.origin+pickMediaPath(film)}})):
        flixiePicks.map((item,index)=>({'@type':'ListItem',position:index+1,url:site.origin+pickPath(item),name:item.title}))});
  }
  if (title) {
    const entity = {
      "@type": title.kind === "movie" ? "Movie" : "TVSeries",
      "@id": url + "#title",
      name: title.title,
      description: title.overview,
      image: "https://image.tmdb.org/t/p/w500" + title.posterPath,
      ...(title.releaseDate
        ? { datePublished: title.releaseDate.slice(0, 10) }
        : {}),
      genre: title.genres,
      ...(title.kind === "movie" && title.runtime
        ? { duration: `PT${title.runtime}M` }
        : {}),
    };
    graph.push(entity);
    const pageEntity = graph.find(item => item["@type"] === "WebPage")!;
    const mainEntity = {"@id": entity["@id"]};
    pageEntity.mainEntity = mainEntity;
    // Describe the existing section without claiming worldwide availability.
    if (title.kind === "movie") pageEntity.hasPart = {
      "@type": "WebPageElement", name: "Where to watch", about: mainEntity,
    };
  }
  if (person) {
    graph.push({ "@type": "Person", "@id": url + "#person", name: person.name,
      description: person.biography, ...(person.portrait ? { image: imageUrl(person.portrait) } : {}),
      ...(person.birthDate ? { birthDate: person.birthDate } : {}), ...(person.deathDate ? { deathDate: person.deathDate } : {}),
      ...(person.department ? { jobTitle: person.department } : {}),
      ...(person.imdbId ? { sameAs: [`https://www.imdb.com/name/${person.imdbId}/`] } : {}) });
    graph.find(entity => entity["@type"] === "WebPage")!.mainEntity = { "@id": url + "#person" };
  }
  if (page !== "home")
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: site.origin + "/",
        },
        ...(pick ? [{ '@type':'ListItem', position:2, name:'Flixie Picks', item:site.origin+'/picks' },{ '@type':'ListItem', position:3, name:pick.title, item:url }] : isFeaturePage(page)
          ? [
              {
                "@type": "ListItem",
                position: 2,
                name: "Features",
                item: site.origin + "/features",
              },
              {
                "@type": "ListItem",
                position: 3,
                name: metadata.label,
                item: url,
              },
            ]
          : [
              {
                "@type": "ListItem",
                position: 2,
                name: metadata.label,
                item: url,
              },
            ]),
      ],
    });
  if (isFeaturePage(page))
    graph.push({
      "@type": "FAQPage",
      "@id": url + "#questions",
      mainEntity: featureContent[page].faqs.map(([name, text]) => ({
        "@type": "Question",
        name,
        acceptedAnswer: { "@type": "Answer", text },
      })),
    });
  const tags = [
    `<title>${escapeHtml(metadata.title)}</title>`,
    `<meta name="description" content="${escapeHtml(metadata.description)}">`,
    `<meta name="robots" content="${isIndexable(page) ? "index, follow" : "noindex"}">`,
  ];
  if (page !== "notFound" && page !== "invite")
    tags.push(
      `<meta name="apple-itunes-app" content="app-id=6779375028${title ? ", app-argument=" + escapeHtml(url) : ""}">`,
    );
  // Private invitations and error responses have no public canonical/entity graph.
  if (isIndexable(page)) tags.push(`<link rel="canonical" href="${url}">`);
  for (const [property, value] of Object.entries({
    "og:type": pick ? "article" : "website",
    "og:site_name": site.name,
    "og:locale": "en_GB",
    "og:title": metadata.title,
    "og:description": metadata.description,
    "og:url": url,
    "og:image": image,
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt": "Flixie - your movie and TV companion",
  }))
    tags.push(`<meta property="${property}" content="${escapeHtml(value)}">`);
  for (const [name, value] of Object.entries({
    "twitter:card": "summary_large_image",
    "twitter:title": metadata.title,
    "twitter:description": metadata.description,
    "twitter:image": image,
    "twitter:image:alt": "Flixie - your movie and TV companion",
  }))
    tags.push(`<meta name="${name}" content="${escapeHtml(value)}">`);
  if (isIndexable(page))
    tags.push(
      `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c")}</script>`,
    );
  return tags.join("\n    ");
}
