# Madrasite — product context

## Current objective

Madrasite is a Chennai-focused civic mapping project. The current milestone combines the interactive map of verified Greater Chennai Corporation ward boundaries and source-backed ward information with a local, anonymous issue-submission MVP. The next authority-data task remains obtaining an authoritative crosswalk for the 92 wards that lack a GCC ward-to-Assembly link.

## In scope now

- Interactive MapLibre GL JS map of Chennai with neutral basemap tiles and unified single-theme teal styling.
- Distinct graphical zone boundaries highlighting borders between GCC zones in a darker, theme-harmonised palette.
- Official ward-boundary extraction, reprojection, validation, and rendering.
- Source-backed static ward, zone, councillor, Zonal Officer, Assembly Constituency, and MLA datasets displayed in the selected-ward card.
- Zoom, pan, return-to-Chennai control, hover, selection, and a small verified-attribute panel.
- Responsive, map-first user interface.
- Local issue reporting with a mandatory WGS84 map coordinate, one JPEG/PNG/WebP photo (up to 10 MiB), and a user-confirmed category: garbage, potholes, damaged poles, or waterlogging.
- Ask for browser geolocation when the report form opens; when location permission is denied or unavailable, require a manual map pin. A report without coordinates cannot be submitted.
- Display clustered, viewport-loaded issue pins and categories on the map. Keep uploaded photos private and absent from public issue responses.
- Run a loopback-only Node.js/TypeScript Express API with PostgreSQL/PostGIS for report persistence, indexed viewport lookup, and ward assignment using the validated 2025 GCC ward polygons.
- Keep photo storage behind an interface: local filesystem for this MVP; private cloud object storage with short-lived direct-upload URLs is a later deployment step.
- Keep a YOLO/classifier adapter contract ready, but do not infer, fabricate, or auto-assign predictions until a separate model/weights/data evaluation is approved. A future model may suggest a category only; the user confirms it.

## Explicitly out of scope now

- Issue resolution tracking, staff dashboards, analytics, and administration.
- Accounts, authentication, live runtime scraping, cloud hosting/storage, and YOLO inference/training.
- Road display layers unless a later decision explicitly requires them.

## Issue-report MVP scope change (2026-11-24)

The project has explicitly expanded from a map-only milestone to include local ticket submission. This is a local development MVP, not a deployed cloud service. Reports are anonymous and publicly visible on the local issue map by exact coordinate and category; original photos are stored locally and are not served through the public issue API. A submitted report must have a coordinate, exactly one supported photo up to 10 MiB, and one of the four approved categories. Browser geolocation is requested first, with manual map placement available as the fallback and correction path.

The service stack is Node.js/TypeScript/Express and PostgreSQL/PostGIS. The API uses a spatial index for viewport queries and tests the point against verified ward polygons with `ST_Covers`, which includes polygon boundary points. A point covered by multiple ward polygons is recorded as boundary-ambiguous rather than assigned to an invented ward. A point outside all loaded GCC wards is rejected with a clear coverage error. Local photo storage is an adapter so cloud storage can be added later without changing the report contract. PostGIS and Express are chosen for the project’s spatial-query and growth requirements, not as a guarantee of zero latency; measure location, upload, API, and database timings separately.

## Data source

The primary source is GCC's 2025 Feature Service:

`https://gisgcc.chennaicorporation.gov.in/server/rest/services/GCCDepts/EDPMobile2025/FeatureServer/layers`

Ward boundaries are layer `2` (`EDP_wardBoundary_2025`). The service reports EPSG:32644; browser GeoJSON must be genuinely reprojected to EPSG:4326, never merely relabelled.

## Visual design & typography direction

- **Typography**: Montserrat is adopted as the current working typeface across UI and basemap glyphs. Font selection is not final and will be revisited in future design iterations.

## Product principles

1. Correct official boundary data before visual polish.
2. Map-first and uncluttered interface.
3. Show confirmed attributes with their source; visibly mark candidate locality labels and never present them as confirmed ward-unit names.
4. Keep future layers independent from the ward layer.
5. Optimise only after measuring actual GeoJSON performance.



