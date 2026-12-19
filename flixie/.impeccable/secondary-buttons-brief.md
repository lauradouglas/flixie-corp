# Solid neutral secondary buttons — selected 19 December 2026

Mode: Operate. The user rejected the purple outlined secondary button and,
after reviewing three working variations, explicitly chose Solid neutral.
Apply that approved choice to the shared connected-website secondary style.
This is a bounded design-system update, not a new identity or deployment.

Standard .fx-button actions use the existing lifted neutral surface/ink,
10px corners,14px/600 labels,11px16px padding and44px minimum height. Navigation
arrows use readable purple. New fx-secondary-hover owns the selected variant's
light/dark hover shade. Existing labelled focus/disabled/active behaviour remains.
The primary modifier explicitly retains its existing16px/700,48px and12px24px
geometry and purple/white role. Selected/soft and bespoke semantic title actions
continue to own their local state styles; text links, choice chips, provider
branding and corporate CTAs are separate roles.

Scope: src/theme.css and src/web/web.css, plus canonical button documentation
and this record. No API, auth, stored state or navigation changes. No new tests
for the reversible CSS edit; run relevant existing action/flow checks and types.
Representative browser checks cover Search, the person-picker task and an
existing dialog's secondary action at desktop/narrow/enlarged-text sizes.
Use fictional local I/O; no account writes or production publication.

Evidence: .impeccable/review/solid-neutral-buttons/. Detector ran once; output
reported advisory documentation drift in existing web.css declarations outside
the edited button block (palette/radius/type), rather than a new mechanical
button defect. Do not broaden this task to repair that existing drift.
