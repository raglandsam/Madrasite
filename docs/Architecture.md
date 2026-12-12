# Madrasite — current architecture

## Repository layout

```text
Madrasite/
├─ AGENTS.md
├─ app/                         # Vite + React + TypeScript frontend
│  ├─ public/data/wards/         # Browser-ready ward geometry
│  └─ src/features/              # Independent map and issue-report features
├─ backend/                      # Loopback Express API, PostGIS migrations, and tests
├─ data/wards/
│  ├─ source/                    # Untouched GCC exports
│  └─ canonical/                 # Validated EPSG:4326 GeoJSON
├─ docs/                         # Shared project context and decisions
└─ scripts/                      # Repeatable extraction/validation tooling
```

## Frontend choices

- React and TypeScript via Vite.
- MapLibre GL JS for interactive rendering.
- The map feature and MapLibre runtime load in a lazy application chunk while `mapPreload.ts` and HTML preloads fetch the basemap style and ward/zone JSON in parallel at boot; authority datasets load only after a ward is selected.
- Map panning and zoom-out are limited to a 50 km periphery rectangle around Chennai's ward center (`minimumZoom: 10`); vector and raster tile sources use the same bounds to avoid requesting out-of-area tiles. This is not an official civic boundary.
- A configurable basemap style URL, never hard-coded throughout components.
- Local GeoJSON for the first map prototype (ward polygons and derived zone boundary lines). Browser copies retain six decimal places and use a `.json` extension for CDN compression; source extracts and canonical geometry remain unchanged. MVT/vector tiles are a later performance option, not an initial requirement.
- Neutral raster basemap style (Carto Voyager without labels) matching the restrained teal/cool-gray design palette.
- The `issues` feature owns configuration validation (`issueConfig.ts`), the issue form, lazy overlay wrapper, API client, issue source/layers, `issues.css` styles, bilingual strings, and location pin flow. Issue layers are clustered in MapLibre, preserved above ward/basemap layers across theme switches, and refreshed from viewport-bounded API queries.
- Issue reporting is explicitly capability-gated by `VITE_API_BASE_URL` (and optional `VITE_ENABLE_ISSUES`) via `resolveIssueConfig`: static-only deployments without a valid API URL run cleanly in map-only mode without loading issue UI or requesting loopback URLs.
- The API base URL is configured with `VITE_API_BASE_URL`, never embedded or defaulted inside component or API client bodies.

## Typography & Theming

- **Current Font**: Montserrat (weights 300–900) is currently configured across all frontend UI elements and vector map text/place-name glyphs.
- **Future Evolution**: Font choices are provisional and subject to future design iteration as branding and multilingual (Tamil / English) civic readability requirements evolve.

## Map feature boundaries

`src/features/map/` owns map configuration, source-property types, ward/zone layers, and ward selection UI. It must not contain database or backend logic.

`src/features/issues/` owns the report form and client-side issue-map behavior. `backend/src/` owns API validation, persistence contracts, local photo storage, and the future classifier interface. The map feature integrates issue layer functions but contains no database or server logic.

## Data flow

```text
GCC Feature Service
  -> source export (EPSG:32644)
  -> reprojection and validation
  -> canonical GeoJSON (EPSG:4326)
  -> browser-ready GeoJSON
  -> MapLibre ward source and layers
```

Retain identifiers and source attributes needed for selection: ward number/ID, zone ID, ward, zone, region, assembly-constituency name, and assembly-constituency number, when present and verified.

## Authority-data extension (2026-10-25)

Static source-backed JSON datasets have been collected for ward cards. They live in data/authorities/source/ (raw), data/authorities/canonical/ (generated canonical records), and app/public/data/authorities/ (browser-ready copies). scripts/build-authority-data.mjs regenerates the records.

The selected-ward card fetches the browser-ready authority JSON separately from map geometry and indexes records by ward number, zone number, and Assembly Constituency ID. Candidate ward labels carry nameConfirmed: no; the UI appends * at render time. Missing records are shown as missing or pending, not inferred. No database or backend is needed for this snapshot.

Only 108 of 200 ward-to-Assembly links are populated in GCC's 2025 ward layer. Keep other links explicitly unmapped until an official crosswalk is available. See docs/WARD_AND_AUTHORITY_DATA.md.

## Local ticket-processing MVP (2026-11-24)

The approved issue-report scope is a local, anonymous MVP. The browser requests geolocation when opening a report form and supports a manual map pin if permission is denied or GPS is unavailable. The report API rejects missing/out-of-range coordinates, unknown categories, missing/multiple files, and photos over 10 MiB. Allowed photo formats are JPEG, PNG, and WebP; the server verifies file signatures instead of trusting the browser MIME value. Categories are `garbage`, `potholes`, `damaged_poles` (Damaged poles), and `water_logging` (Waterlogging). The user selects the category in this phase.

The backend is Node.js/TypeScript with Express and PostgreSQL/PostGIS. `backend/migrations/001_initial.sql` creates the spatial schema and GiST indexes. `backend/src/seedWards.ts` imports the unchanged, validated canonical GCC 2025 ward GeoJSON; it refuses to seed unless all 200 expected ward features and verified IDs are present. Report assignment uses `ST_Covers`: exactly one matching ward is assigned, multiple matches are stored as boundary-ambiguous with no guessed ward ID, and no match is rejected. Issue retrieval requires a WGS84 viewport bounding box and uses the spatial index; responses contain coordinates, category, ward match, and timestamp only—never photo URLs.

Photos are written outside the public web root through `PhotoStorage`; an unsuccessful database insert triggers cleanup. The service binds to loopback and local CORS origins only. Local files belong to the operating-system account running the API; there is no per-user access control. This is not a cloud deployment or an internet-facing security configuration. In a later hosted phase, replace local storage with private object storage and short-lived signed direct uploads, and tune connection pooling, rate limiting, and operational controls against measured load.

`backend/src/classifier.ts` defines a future category-suggestion adapter but deliberately has no configured model and is not called by report submission. The separate YOLO decision must identify civic-trained weights, licensing/provenance, category mapping, and evaluation targets. Suggestions must remain user-confirmed. Submission should never wait for future inference.

## Branch & integration workflow (`feature/ticket-processing-mvp`)

- Keep issue UI styles isolated in `app/src/features/issues/issues.css` and keep backend/issue logic outside `src/features/map/` so shared-file edits in `ChennaiMap.tsx` and `App.css` remain minimal.
- Pull updates from `main` into `feature/ticket-processing-mvp` via `git merge main` during active backend development so `feature/ticket-processing-mvp` stays cleanly ahead of `main` with zero conflicts at final integration.
- Before merging `feature/ticket-processing-mvp` back into `main` (which deploys `app/dist` as a static site on Render), verify frontend lint/build/tests, backend tests/migrations, and ensure static builds keep `VITE_API_BASE_URL` unset until the backend is hosted.

