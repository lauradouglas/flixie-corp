# Popular and highly rated show coverage, 13 December 2026

The user requested indexable popular/highly rated shows, then prioritised adapting
Flixie’s existing Body TikTok into a blog post. They confirmed the adaptation.

## Show pages

Added eight complete public show snapshots, retaining all 202 movie records and
both existing show records unchanged. The existing catalogue page supplies real
server-rendered links, title routes supply canonical HTML and TVSeries metadata,
and the sitemap includes each new URL. Ordinary nonselected title routes retain
their existing noindex fallback. The 25 explicit movie exclusions are unchanged.

| Show | ID | Selection |
| --- | ---: | --- |
| The Body | 291507 | User’s specific title; current series interest |
| Stranger Things | 66732 | Present in the current public popular feed |
| Breaking Bad | 1396 | Established acclaimed drama; current top-rated feed |
| Chernobyl | 87108 | Acclaimed limited series |
| Better Call Saul | 60059 | Acclaimed drama |
| Severance | 95396 | Popular prestige mystery |
| Arcane | 94605 | Acclaimed animation; current top-rated feed |
| Attack on Titan | 1429 | Acclaimed anime and the founder’s established taste |

Metadata was fetched anonymously from the existing public `/shows/id/:id` API
with `includeReviews=false&includeTmdbRating=false`, checked against each expected
ID/title and projected through the existing `fetchTitles`/`publicTitle` validator.
Scores, reviews, people, account data and provider availability are not saved.
Public `/shows/popular` and `/shows/top_rated` were checked on 13 December.
Selection is editorial, not a claim that these are the top eight shows worldwide.

Measured production output: 247 pages, 240 sitemap URLs, 17,815 / 18,000 routing
bytes, 352 files and 19.02 MB. Azure Free guards and movie ceiling are unchanged.
Only 185 routing bytes remain, so further title expansion needs capacity review.
The weekly movie refresh preserves these show records without fetching TV.
The existing build-time weekly-TV feed returns 404 and keeps its dated saved Home
shelf as designed; this data-only indexing change does not repair that endpoint.

## Body article

Title: **The Body: 4 films that helped inspire it**.
Proposed URL: `/picks/the-body-films-that-inspired-it`.
Copy and CMS-ready input: `../editorial-drafts/the-body-influences-2026-12-13/`.
This adapts the published film-influences TikTok, not the founder’s separate
November opinion post. Four complete portrait posters and the correct versions:
Carrie (1976, 7340), Jennifer’s Body (2009, 19994), Heavenly Creatures (1994, 1024),
Mean Girls (2004, 10625). Netflix Tudum’s creator interview was rechecked:
https://www.netflix.com/tudum/articles/the-body-trailer .
Influence attribution is sourced; the spoiler-free film commentary is Flixie’s
editorial writing. No chart rank, invented rating or founder reaction is added.
Production editorial schema, publishability and server-owned media resolution
pass locally. Publication is pending an authenticated CMS session. The article
is not injected into a local published fixture or claimed live. Once published,
the existing build snapshots all published posts and generates the article’s
crawlable copy, canonical URL, BlogPosting schema, hub link and sitemap lastmod.

Google controls crawl/index timing; sitemap eligibility is not verified Google
indexing. No Search Console submission or actual index inclusion is claimed.
