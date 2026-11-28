# Complete Avengers public coverage — 28 November 2026

The user confirmed the full Avengers series should be covered in both app search
and Google-searchable public title pages. All six films appear on page one of the
production app search and return complete anonymous movie details. The public
snapshot lacked The Avengers, Age of Ultron and Secret Wars; Infinity War,
Endgame and Doomsday were already present.

This release adds those three missing records through the existing public-only
metadata validator, including an unknown/null runtime for the upcoming Secret
Wars. All six are editorial priorities and link to other published Avengers
pages through the shared related-title selection. Existing Nolan/space links,
including Interstellar, retain their coverage.

All 201 previous title records (199 films and two TV records), the four Dune
films and all 25 explicit exclusions remain unchanged. No old URL is dropped to
make space. The bounded movie ceiling moves from 200 to exactly 202 to retain
those records plus the three requested films. Both refresh scripts share the
same ceiling; a full weekly catalogue continues skipping additions. The actual
Azure guards remain 18,000 routing bytes, 200 MB and 12,000 files, with no plan
upgrade. Measured: 17,046 routing bytes, 17.93 MB and 317 reserved/deployed files.

TypeScript, all 175 web tests, analytics, production build and SEO/HTTP checks
pass. Output: 231 rendered pages, 225 sitemap URLs. Only public facts are stored;
no scores, reviews, people or private activity enter the snapshot. Public pages
are indexable and discoverable through the sitemap; Google crawl/index timing
is outside the deployment. The existing registered sitemap URL is unchanged.
