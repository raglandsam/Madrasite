# Madrasite repository guidance

Read `docs/Context.md` and `docs/Architecture.md` before changing product code.

## Current milestone

Build the interactive Chennai ward map and the approved local ticket-submission MVP documented in `docs/Context.md`. The MVP includes anonymous issue submission with required coordinates, one photo, a user-selected category, PostGIS ward matching, and issue pins on the map. Do not add accounts, staff triage, dashboards, cloud deployment, or live YOLO inference.

keep in mind the scope is ever expanding, not stale, so refer to docs/ too
## Data rules

- GCC's 2025 Feature Service is the primary ward-boundary source.
- Keep source extracts, validated canonical data, and browser rendering data separate.
- Never replace a source export with simplified geometry.
- Do not invent civic, ward, or councillor data.

## Change discipline

- Keep changes small and focused.
- Update `docs/ChangeLogs.md` for material user-visible, architectural, or data-pipeline changes.
- Keep configuration and source URLs out of component bodies.
- Keep API, report, and classifier contracts in their feature/service boundaries; do not put backend product logic in `src/features/map/`.
- The local API binds to loopback. Keep local photos private and never return photo URLs in issue/map responses.

- Read the project docs before making changes.
- Keep scope aligned to the current approved milestone.
- Do not silently change architecture, data sources, or product scope.
- Record material decisions and implementation changes in `docs/ChangeLogs.md`.
- Run the applicable verification before declaring work complete.
- Ask the user to enable high consumption before substantial, resource-intensive,
  high-depth implementation, architecture, visual-polish, or robustness work.