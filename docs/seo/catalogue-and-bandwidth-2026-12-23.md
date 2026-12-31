# Flixie search coverage and bandwidth, 23 December 2026

The local build adds 162 search pages and retains all 242 URLs in the [live sitemap](https://www.flixie.co.uk/sitemap.xml) checked on 23 December. The 25 earlier film exclusions still open as ordinary shared links with noindex. These changes are local. Google decides [which URLs to crawl and index](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

| Measure | Live at review | Local build |
| --- | ---: | ---: |
| Film pages | 202 | 276 |
| Series pages | 10 | 98 |
| Published articles | 8 | 8 |
| Distinct titles in these articles with an indexable page | 11 of 50 | 50 of 50 |
| Total sitemap URLs | 242 | 404 |
| Full static site | 20.11 MB | 22.43 MB |
| Routing configuration | 17,815 bytes | 15,359 bytes |
| Main JavaScript file before compression | 623,326 bytes | 578,577 bytes |
| Google button font | 2,017,688 bytes | 2,236 bytes |

The [production build](https://github.com/lauradouglas/flixie-corp/actions/runs/51345680091/job/158627978311) matches the site's release marker at the time of measurement. The local build used Node 24.24.0, the saved discovery feed and eight current published posts. All original title records were compared field by field. Existing public API projections supply the new records. The selection combines films and series featured in Picks with familiar franchises, comedies, drama, anime and popular series. No search volume or ranking is assumed.

## How new pages reach search engines

Each selected title has an HTML directory index, a canonical URL, Movie or TVSeries data and a crawlable link from [Films & TV](https://www.flixie.co.uk/films). Exact routes precede the noindex fallbacks under [Azure first-match routing](https://learn.microsoft.com/en-us/azure/static-web-apps/configuration). The weekly GB refresh has room for 24 more films before the 300-film cap. TV additions remain curated. The routing guard remains 18,000 bytes. Verify exact routes, the legacy redirects and unknown IDs on an Azure preview before release.

The existing hourly comparison identifies published, edited and archived posts. Each published post gets a full HTML article, hub link, canonical URL, BlogPosting markup and sitemap modification date. A local build with 15 additional test posts verified all 23 URLs across the pagination boundary, with byte-identical shared JavaScript. A second check rejected a published post missing from the sitemap. See [how Picks is published](../../flixie/docs/flixie-picks.md).

## What 100 GB can serve

These figures count one cold visit through each sequence, including cached assets within that visit. They count transfers from the static website only. TMDB, the separate Flixie API and other hosts are excluded. The local Chrome preview used Brotli compression and cache lifetimes based on the live site. No real account was used. Repeat visits with a warm cache can be smaller.

| Visit | Live site | Local estimate |
| --- | ---: | ---: |
| Home with scrolling | 0.50 MB | 0.47 MB |
| Home, Interstellar, Anne Hathaway, Grey’s Anatomy | 0.55 MB | 0.52 MB |
| Home, Films & TV, Alien, Breaking Bad | 0.61 MB | 0.59 MB |
| Picks hub, rewatch article, Arrival | 0.90 MB | 0.87 MB |
| Direct sign-in | 2.44 MB | 0.39 MB |
| Desktop catalogue sequence above followed by sign-in | about 2.64 MB | 0.60 MB |

A planning example uses 90% ordinary browsing and 10% Picks visits. The midpoint for ordinary browsing is about 0.58 MB live and 0.56 MB locally. If 14% of visits also open a sign-in or join page with a cold font cache, allow an extra 2.03 MB for each such visit live or 0.011 MB locally. This gives roughly 0.90 MB live and 0.59 MB locally. With 100,000 MB available the model gives about 111,000 and 169,000 visits respectively. Reserving 20% for crawlers, optional scripts, other pages and uncertainty gives planning figures of about 89,000 and 135,000. Other Static Web Apps sharing the subscription consume part of this [monthly allowance](https://learn.microsoft.com/en-us/azure/static-web-apps/quotas). This is a capacity estimate, not a traffic forecast.

## Added films

| Title | Year | URL path | Related article |
| --- | --- | --- | --- |
| A Quiet Place | 2018 | `/movies/447332` |  |
| About Time | 2013 | `/movies/122906` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| Aftersun | 2022 | `/movies/965150` | [Pick](https://www.flixie.co.uk/picks/films-that-hit-differently-the-second-time) |
| Behemoth! | 2026 | `/movies/1452168` | [Pick](https://www.flixie.co.uk/picks/december-2026-uk-cinema-picks) |
| Brittany Runs a Marathon | 2019 | `/movies/529862` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| Captain America: Brave New World | 2025 | `/movies/822119` | [Pi ck](https://www.flixie.co.uk/picks/what-to-watch-before-avengers-doomsday) |
| Captain America: The First Avenger | 2011 | `/movies/1771` |  |
| Captain America: The Winter Soldier | 2014 | `/movies/100402` |  |
| Carrie | 1976 | `/movies/7340` | [Pick](https://www.flixie.co.uk/picks/the-body-films-that-inspired-it) |
| Children of Blood and Bone | 2027 | `/movies/621304` | [Pick](https://www.flixie.co.uk/picks/january-2027-movie-release-dates-uk-us) |
| Creed | 2015 | `/movies/312221` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| Doctor Strange | 2016 | `/movies/284052` |  |
| Elsinore | 2026 | `/movies/1599230` | [Pick](https://www.flixie.co.uk/picks/january-2027-movie-release-dates-uk-us) |
| Godzilla x Kong: Supernova | 2027 | `/movies/1288438` | [Pick](https://www.flixie.co.uk/picks/2027-movie-release-dates-uk-us) |
| Gone Girl | 2014 | `/movies/210577` |  |
| Guardians of the Galaxy | 2014 | `/movies/118340` |  |
| Heavenly Creatures | 1994 | `/movies/1024` | [Pick](https://www.flixie.co.uk/picks/the-body-films-that-inspired-it) |
| Home Alone | 1990 | `/movies/771` | [Pick](https://www.flixie.co.uk/picks/christmas-movies-streaming-uk-us-2026) |
| Howl's Moving Castle | 2004 | `/movies/4935` |  |
| Iron Man 2 | 2010 | `/movies/10138` |  |
| Iron Man 3 | 2013 | `/movies/68721` |  |
| It | 2017 | `/movies/346364` |  |
| Jennifer's Body | 2009 | `/movies/19994` | [Pick](https://www.flixie.co.uk/picks/the-body-films-that-inspired-it) |
| Joker | 2019 | `/movies/475557` |  |
| Jumanji: Open World | 2026 | `/movies/1260649` | [Pick](https://www.flixie.co.uk/picks/december-2026-uk-cinema-picks) |
| King | 2026 | `/movies/1145110` | [Pick](https://www.flixie.co.uk/picks/december-2026-uk-cinema-picks) |
| Klaus | 2019 | `/movies/508965` | [Pick](https://www.flixie.co.uk/picks/christmas-movies-streaming-uk-us-2026) |
| Legally Blonde | 2001 | `/movies/8835` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| Mean Girls | 2004 | `/movies/10625` | [Pick](https://www.flixie.co.uk/picks/the-body-films-that-inspired-it) |
| Narnia: The Magician's Nephew | 2027 | `/movies/1147572` | [Pick](https://www.flixie.co.uk/picks/2027-movie-release-dates-uk-us) |
| Onslaught | 2026 | `/movies/1284046` | [Pick](https://www.flixie.co.uk/picks/december-2026-uk-cinema-picks) |
| Perfect Blue | 1998 | `/movies/10494` | [Pick](https://www.flixie.co.uk/picks/films-that-hit-differently-the-second-time) |
| Psycho | 1960 | `/movies/539` |  |
| Shrek 5 | 2027 | `/movies/421892` | [Pick](https://www.flixie.co.uk/picks/2027-movie-release-dates-uk-us) |
| Shutter Island | 2010 | `/movies/11324` | [Pick](https://www.flixie.co.uk/picks/films-that-hit-differently-the-second-time) |
| Soul | 2020 | `/movies/508442` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| Spider-Man | 2002 | `/movies/557` |  |
| Spider-Man 2 | 2004 | `/movies/558` |  |
| Spider-Man 3 | 2007 | `/movies/559` |  |
| Spider-Man: Beyond the Spider-Verse | 2027 | `/movies/911916` | [Pick](https://www.flixie.co.uk/picks/2027-movie-release-dates-uk-us) |
| Spider-Man: Far From Home | 2019 | `/movies/429617` |  |
| Spider-Man: Homecoming | 2017 | `/movies/315635` |  |
| Spirited | 2022 | `/movies/632856` | [Pick](https://www.flixie.co.uk/picks/christmas-movies-streaming-uk-us-2026) |
| Star Wars: Episode I - The Phantom Menace | 1999 | `/movies/1893` |  |
| Star Wars: Episode II - Attack of the Clones | 2002 | `/movies/1894` |  |
| Star Wars: Episode III - Revenge of the Sith | 2005 | `/movies/1895` |  |
| Star Wars: Starfighter | 2027 | `/movies/1417668` | [Pick](https://www.flixie.co.uk/picks/2027-movie-release-dates-uk-us) |
| Star Wars: The Force Awakens | 2015 | `/movies/140607` |  |
| Star Wars: The Last Jedi | 2017 | `/movies/181808` |  |
| Star Wars: The Rise of Skywalker | 2019 | `/movies/181812` |  |
| That Christmas | 2024 | `/movies/645757` | [Pick](https://www.flixie.co.uk/picks/christmas-movies-streaming-uk-us-2026) |
| The Amazing Spider-Man | 2012 | `/movies/1930` |  |
| The Angry Birds Movie 3 | 2026 | `/movies/1300926` | [Pick](https://www.flixie.co.uk/picks/december-2026-uk-cinema-picks) |
| The Beekeeper 2 | 2027 | `/movies/1440769` | [Pick](https://www.flixie.co.uk/picks/january-2027-movie-release-dates-uk-us) |
| The Chronicles of Narnia: The Lion, the Witch and the Wardrobe | 2005 | `/movies/411` |  |
| The Fantastic 4: First Steps | 2025 | `/movies/617126` | [Pick](https://www.flixie.co.uk/picks/what-to-watch-before-avengers-doomsday) |
| The Handmaiden | 2016 | `/movies/290098` | [Pick](https://www.flixie.co.uk/picks/films-that-hit-differently-the-second-time) |
| The Hunger Games | 2012 | `/movies/70160` |  |
| The Hunger Games: Catching Fire | 2013 | `/movies/101299` |  |
| The Hunger Games: Mockingjay - Part 1 | 2014 | `/movies/131631` |  |
| The Hunger Games: Mockingjay - Part 2 | 2015 | `/movies/131634` |  |
| The Muppet Christmas Carol | 1992 | `/movies/10437` | [Pick](https://www.flixie.co.uk/picks/christmas-movies-streaming-uk-us-2026) |
| The Pursuit of Happyness | 2006 | `/movies/1402` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| The Secret Life of Walter Mitty | 2013 | `/movies/116745` | [Pick](https://www.flixie.co.uk/picks/films-to-start-the-new-year-right) |
| The Shining | 1980 | `/movies/694` |  |
| The Sixth Sense | 1999 | `/movies/745` |  |
| The Wolf of Wall Street | 2013 | `/movies/106646` |  |
| Thor | 2011 | `/movies/10195` |  |
| Thor: Love and Thunder | 2022 | `/movies/616037` |  |
| Thor: Ragnarok | 2017 | `/movies/284053` |  |
| Thor: The Dark World | 2013 | `/movies/76338` |  |
| Thunderbolts\* | 2025 | `/movies/986056` | [Pick](https://www.flixie.co.uk/picks/what-to-watch-before-avengers-doomsday) |
| Werwulf | 2026 | `/movies/1421903` | [Pick](https://www.flixie.co.uk/picks/january-2027-movie-release-dates-uk-us) |
| X-Men: Days of Future Past | 2014 | `/movies/127585` | [Pick](https://www.flixie.co.uk/picks/what-to-watch-before-avengers-doomsday) |

## Added TV shows

| Title | First year | URL path | Related article |
| --- | --- | --- | --- |
| Adventure Time | 2010 | `/shows/15260` |  |
| American Dad! | 2005 | `/shows/1433` |  |
| Andor | 2022 | `/shows/83867` |  |
| Arrow | 2012 | `/shows/1412` |  |
| Avatar: The Last Airbender | 2005 | `/shows/246` |  |
| Billions | 2016 | `/shows/62852` |  |
| Black Mirror | 2011 | `/shows/42009` |  |
| Bridgerton | 2020 | `/shows/91239` |  |
| Broadchurch | 2013 | `/shows/1427` |  |
| Buffy the Vampire Slayer | 1997 | `/shows/95` |  |
| Chainsaw Man | 2022 | `/shows/114410` |  |
| Chicago P.D. | 2014 | `/shows/58841` |  |
| Daredevil: Born Again | 2025 | `/shows/202555` |  |
| Death Note | 2006 | `/shows/13916` |  |
| Demon Slayer: Kimetsu no Yaiba | 2019 | `/shows/85937` |  |
| Dexter | 2006 | `/shows/1405` |  |
| Doctor Who | 2005 | `/shows/57243` |  |
| Elite | 2018 | `/shows/76669` |  |
| Fallout | 2024 | `/shows/106379` |  |
| Family Guy | 1999 | `/shows/1434` |  |
| Firefly | 2002 | `/shows/1437` |  |
| Fleabag | 2016 | `/shows/67070` |  |
| Friends | 1994 | `/shows/1668` |  |
| Frieren: Beyond Journey's End | 2023 | `/shows/209867` |  |
| FROM | 2022 | `/shows/124364` |  |
| Game of Thrones | 2011 | `/shows/1399` |  |
| Grey's Anatomy | 2005 | `/shows/1416` |  |
| House | 2004 | `/shows/1408` |  |
| House of Cards | 2013 | `/shows/1425` |  |
| House of the Dragon | 2022 | `/shows/94997` |  |
| How I Met Your Mother | 2005 | `/shows/1100` |  |
| Industry | 2020 | `/shows/90812` |  |
| INVINCIBLE | 2021 | `/shows/95557` |  |
| Jujutsu Kaisen | 2020 | `/shows/95479` |  |
| Law & Order: Special Victims Unit | 1999 | `/shows/2734` |  |
| Loki | 2021 | `/shows/84958` | [Pick](https://www.flixie.co.uk/picks/what-to-watch-before-avengers-doomsday) |
| Lost | 2004 | `/shows/4607` |  |
| Lucifer | 2016 | `/shows/63174` |  |
| Mad Men | 2007 | `/shows/1104` |  |
| Marvel's Daredevil | 2015 | `/shows/61889` |  |
| Marvel's Luke Cage | 2016 | `/shows/62126` |  |
| Modern Family | 2009 | `/shows/1421` |  |
| Money Heist | 2017 | `/shows/71446` |  |
| Mr. Robot | 2015 | `/shows/62560` |  |
| Narcos | 2015 | `/shows/63351` |  |
| Normal People | 2020 | `/shows/89905` |  |
| One Piece | 1999 | `/shows/37854` |  |
| Only Murders in the Building | 2021 | `/shows/107113` |  |
| Outer Banks | 2020 | `/shows/100757` |  |
| Parasyte: The Grey | 2024 | `/shows/208825` |  |
| Peaky Blinders | 2013 | `/shows/60574` |  |
| Percy Jackson and the Olympians | 2023 | `/shows/103540` |  |
| Planet Earth II | 2016 | `/shows/68595` |  |
| Rick and Morty | 2013 | `/shows/60625` |  |
| Seinfeld | 1989 | `/shows/1400` |  |
| Sherlock | 2010 | `/shows/19885` |  |
| Shōgun | 2024 | `/shows/126308` |  |
| Silo | 2023 | `/shows/125988` |  |
| Slow Horses | 2022 | `/shows/95480` |  |
| Solo Leveling | 2024 | `/shows/127532` |  |
| Sons of Anarchy | 2008 | `/shows/1409` |  |
| SPY x FAMILY | 2022 | `/shows/120089` |  |
| Squid Game | 2021 | `/shows/93405` |  |
| Star Trek: Picard | 2020 | `/shows/85949` |  |
| Taxi Driver | 2021 | `/shows/119769` |  |
| Ted Lasso | 2020 | `/shows/97546` |  |
| The Bear | 2022 | `/shows/136315` |  |
| The Big Bang Theory | 2007 | `/shows/1418` |  |
| The Boys | 2019 | `/shows/76479` |  |
| The Crown | 2016 | `/shows/65494` |  |
| The Flash | 2014 | `/shows/60735` |  |
| The Last Kingdom | 2015 | `/shows/63333` |  |
| The Last of Us | 2023 | `/shows/100088` |  |
| The Mandalorian | 2019 | `/shows/82856` |  |
| The Office | 2005 | `/shows/2316` |  |
| The Penguin | 2024 | `/shows/194764` |  |
| The Pitt | 2025 | `/shows/250307` |  |
| The Simpsons | 1989 | `/shows/456` |  |
| The Sopranos | 1999 | `/shows/1398` |  |
| The Walking Dead | 2010 | `/shows/1402` |  |
| The White Lotus | 2021 | `/shows/111803` |  |
| The Witcher | 2019 | `/shows/71912` |  |
| Tulsa King | 2022 | `/shows/153312` |  |
| Twin Peaks | 1990 | `/shows/1920` |  |
| Vinland Saga | 2019 | `/shows/88803` |  |
| WandaVision | 2021 | `/shows/85271` |  |
| Wednesday | 2022 | `/shows/119051` |  |
| Westworld | 2016 | `/shows/63247` |  |
