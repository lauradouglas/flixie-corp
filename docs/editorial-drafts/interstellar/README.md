# What to watch after Interstellar

The article and six scene matches in [article.json](article.json) are the review
copy of the private draft in the companion FlixieBE migration. After release
the Admin record owns the published text. The website builds from the public
Picks API. This folder never adds posts to the public feed.

## Local review

From `flixie/` with the project's Node version and dependencies installed, run

```sh
VITE_REGIONAL_SIGNUP=true npm run build
node scripts/preview-signup-fixture.mjs --interstellar
```

Open [Interstellar](http://127.0.0.1:4199/movies/157336) at phone width.
Follow **Find your next watch** below Where to watch. On the
[article](http://127.0.0.1:4199/picks/what-to-watch-after-interstellar),
try a poster, the Watchlist controls and **Vote for your favourite scene**.
A guest can see the match immediately. Use a fictional email and password
in the local sign-in form, then confirm the vote, reload and change it.
The fixture simulates authentication and the API. Its data stays in this
browser. **New member demo** clears the fictional choices.

## Release after approval

1. Apply the companion additive migration through the approved release flow
   and release the API. It leaves a draft in Admin and skips an existing slug.
2. Release the website. Check the policy publication date and review the
   draft and six catalogue records in Admin before publishing the post.
3. Publish once approved. The next Picks sync and build generate the teaser,
   search metadata, structured data, links and sitemap entry. Check
   `/picks/what-to-watch-after-interstellar` and `/sitemap.xml` on the
   released site. Archiving disables votes immediately. The next build
   removes the article and discovery links.

In Admin, use **Reader poll** to set up a title ballot or a question
with film and TV recommendations. You can edit or remove an unpublished
ballot. Publishing locks its question, options and matches. Readers only
see aggregate results after confirming their own vote. The preview uses
99 fictional votes plus the preview account, with no production requests
to the voting API.
