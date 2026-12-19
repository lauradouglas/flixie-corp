# Website release — Advanced Search and Solid neutral buttons

The user explicitly requested production deployment of both prepared website
changes on 19 December 2026. This supersedes their earlier local-only status.
The release extends the live `7e751144938935b624620f3de933f8fb9ffeaf79` base with
Advanced Search (`0c7c5cb`) and the selected shared secondary style (`8ce211d`).

Search gains an Advanced entry and a public two-person task. Actors, directors
and crew are matched through both complete film/TV credit lists, keyed by media
type plus title ID. Results show both people's roles and support local
All / Films / Shows filtering, title navigation and Back restoration. Search
pickers support paging, cancellation and retry; obsolete responses are rejected.
The example pair resolves Robert Pattinson and Christopher Nolan by name. Actual
catalogue data determines their shared titles and result count.

Shared connected-website secondary actions use the user-selected Solid neutral
fill, readable ink, purple navigation arrows, 14px/600 labels, 10px corners and
44px minimum targets. Existing primary and scoped semantic roles are retained.
The canonical design record and sidecar describe this approved system change.
No native app, backend, schema, authentication or account-data change is included.

## Release verification

The exact prepared UI passed its scoped independent finish reviews and browser
checks. The full release pass on Node 24.24.0 confirms:

- TypeScript and all 303 website regressions pass, with no failures or skips.
- Campaign consent/privacy and signup-dimension checks pass. Locally the existing
  analytics script runs via `node --import tsx` because the sandbox disallows the
  tsx CLI's IPC listener; the hosted workflow retains its normal npm command.
- The standard production build refreshes published editorial data, then creates
  client/SSR output with 248 prerendered pages and 241 sitemap URLs.
- SEO, local HTTP routes, association JSON, noindex/404 handling, invitation,
  shared-media, feature-page, store/download and campaign routing checks pass.
- Azure Free budgets pass: 17,815 routing bytes, 353 files, 19.09 MB output.

The existing weekly TV preparation endpoint returns 404 and retains its saved
11 December snapshot. Vite retains its existing large-chunk advisory. These are
not changes to the Advanced Search credit endpoints. Fixture scripts and mockup
assets are outside the production graph; the live feature uses public APIs.

Publication follows the existing draft PR/checks/Azure preview and main workflow.
Release notifications remain disabled. Verify the exact `release.json` commit,
actual public person searches/shared credits and deployed secondary styling.
Production verification is read-only. The final deployment receipt is kept in
the conversation's `website-release-20261219/` artifact directory and product
idea memory; preparation alone does not establish publication.
