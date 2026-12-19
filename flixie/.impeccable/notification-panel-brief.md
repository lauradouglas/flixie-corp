# Notification side panel — 19 December 2026

Mode: Operate. A narrow, code-led extension of the established website visual
system. User finds the full-width notification page ugly and explicitly asks
for a sidebar on desktop and tablet. This is authorisation to implement the
panel locally, not to publish a release. No concept tournament or new assets.

At 641px and above, the member bell opens a right-edge panel over the current
page, preserving its mounted content, URL, filters and scroll. A direct inbox
URL opens over Home and Close falls back to Home. Below that breakpoint the
bell retains the phone page; resizing an open panel preserves inbox access.
This user-requested side panel is a specific exception to the usual centred
website dialog rule. Other dialogs retain their own presentation.

First viewport: `min(30rem, calc(100% - 32px))` width, `100dvh` height, full-height
right edge, visible current page behind a quiet scrim; a short header, close
control, All activity/Unread filters,
refresh and Mark all read above compact notification rows. Each row keeps the
actor's own badge border, title, wrapped message, timestamp, destination and
read toggle. Subtle purple dots/tint identify unread activity. Between-item
rules replace oversized stacked cards. Row and empty/error paragraphs use
`.875rem` with `1.5` leading; row titles and contextual actions also use the
existing `.875rem` step. Sender/timestamp/filter-count metadata keeps its
`.75rem` role. All rem sizes scale with the root text size; the 480px default
panel can grow to preserve wrapping, bounded by viewport width minus 32px.
No new font, palette or shared secondary-button changes.

Interaction: brief right-edge entry, independent list scrolling, standard native
dialog focus protection, Escape/backdrop/Close dismissal and focus return. Reduce
Motion skips the entry animation. Read acknowledgements update visible items
and counts without refetching background library data. Account changes dismiss
private content; stale asynchronous completions cannot publish after unmount.

Quality bar: usable desktop/tablet/phone/landscape and doubled text; no clipped
message, lost border, inaccessible final row or trailing divider. Preserve
pagination/retry/error/empty states and safe server-projected destinations.
Existing social model/privacy/transport tests remain authoritative. Use the
loopback-only in-memory notification fixture with fictional accounts and titles
The Odyssey, Alien, Spider-Man and Obsession; no database seed is required for
this frontend-only change and no real account is used.

Completed evidence: the implementation verification records 30 focused checks,
TypeScript and separate client/SSR compilations passing on native Node 24.24.0,
with the existing client chunk advisory. Nine original viewport/state captures
cover desktop, dark/light/enlarged tablet, phone, enlarged small phone and short
landscape including its final loaded row. The initial independent finish review
found only the inherited empty/error paragraph sizes; the notification-scoped
fix now measures 14px/21px and 28px/42px with doubled text. `verdict.md` scores
that material fix resolved and returns ship for the scored fix only, retaining
the initial review's limits. No production or physical-device acceptance.

This remains a local extension on `codex/website-notification-panel-20261219`.
Preserve incumbent `DESIGN.md` and `.impeccable/design.json`: the right-edge
placement is this user-requested surface exception, and its layout, shadow and
entry motion are not new shared system tokens. Reproduction and review details
live in `docs/notification-panel.md` and the adjacent review documentation.

Deployment follow-up: after reviewing the preview, the user explicitly approved
production publication on 19 December 2026. This supersedes the original local-only
release status, without altering the accepted design or expanding the feature.
Use the existing checked PR/Azure workflow, keep release messages disabled and
verify the exact live revision. Preparation alone is not deployment evidence.
