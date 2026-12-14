# Change log

## 2026-12-14 - Correct Zone 1 Ward 1/2 candidate locality labels

- Swapped the supplied candidate labels to Ward 1: Ennore and Ward 2: Kathivakkam, retaining candidate status because GCC does not publish a single canonical locality name per ward.
- Cross-checked against the [GCC 2022 Area Sabha Gazette](https://chennaicorporation.gov.in/gcc/area_sabha/pdf/gazette.pdf), whose Ward 1 street list includes Ennore Express Road and Ennore Kuppam, and whose Ward 2 list includes Nehru Nagar and Kathivakkam High Road. This supports these locality candidates, not official canonical ward names; the user also checked the GCC map and Google Maps.
- Reviewed repeated locality labels: Choolaimedu appears for Wards 105 and 109. GCC polling-area records for Ward 105 and the GCC Area Sabha Gazette for Ward 109 list Choolaimedu streets in each, so this duplicate is supported and is not evidence of a row swap by itself. Sources: [Ward 105 polling-area list](https://portal.chennaicorporation.gov.in/gcc/election/Blo_PollingStations/polling_stations/21-Anna%20Nagar/21.pdf#page=31); [GCC Area Sabha Gazette](https://chennaicorporation.gov.in/gcc/area_sabha/pdf/gazette.pdf).
- Ward 113's candidate label contains "Teplicane"; GCC street-vendor records use "Triplicane" for Ward 113, but do not establish the extra "East" label, so it remains a candidate and unchanged. [GCC Zone 9 street-vendor list](https://chennaicorporation.gov.in/gcc/pdf/Zone%209.pdf#page=108).
- Ward 187's candidate "Apollo Apollo Nagar" is unsupported by the official records checked. GCC's draft lists Ward 187 streets and Madipakkam Main Road, and GCC's facility listing places a Ward 187 facility in Madipakkam; that does not establish a single replacement ward label, so it remains unchanged and unconfirmed. Sources: [GCC draft delimitation report](https://chennaicorporation.gov.in/delimitation_draft/pdf/DELIMITATION_OF_WARDS_DRAFT_PROPOSAL_ENGLISH.pdf#page=206); [GCC location service](https://chennaicorporation.gov.in/gcc/citizen-details/location-service/ser_ammaunavagam.jsp).

## 2026-12-14 - Fresh-cache boundary TopoJSON & parallel TileJSON/tile preload

- Added `.github/instructions/cloud-and-reliability.instructions.md` documenting Cloudflare R2 vs. AWS credit usage, exact provider migration paths, and long-term engineering standards.
- Generated `app/public/data/wards/chennai-boundaries.topo.json` (`scripts/build-browser-topojson.mjs`, quantized `1e6`, `425.3 KB` raw / `142.6 KB` gzip vs. `1,934.2 KB` / `453.3 KB` GeoJSON) and decoded it via `loadBoundaryData` in `app/src/features/map/mapPreload.ts` with automatic GeoJSON fallback while keeping canonical `data/` untouched.
- Bundled default OpenFreeMap dark/positron styles (`app/src/features/map/styles/`), local `ofm` sprites (`app/public/sprites/`), and Latin+Tamil `Noto Sans Regular` glyph blocks (`app/public/fonts/Noto Sans Regular/`) with `basemapHelpers.ts` so `MapLibreMap` and Dark ↔ Light switching initialize without blocking on remote `style.json` / font/sprite fetches, while warming `planet` TileJSON in parallel and starting `ChennaiMap` chunk loading at boot (`App.tsx`).
- Added `scripts/build-chennai-pmtiles.mjs` (producing `13.43 MiB` `chennai.pmtiles` across `z=9..14`, `663` OpenMapTiles tiles, ignored in `.gitignore`), registered the `pmtiles` protocol in `ChennaiMap.tsx`, defaulted `MAP_CONFIG.pmtilesUrl` (`mapConfig.ts`) to the Mumbai `ap-south-1` S3 archive (`https://madrasite-tiles-chennai.s3.ap-south-1.amazonaws.com/chennai.pmtiles`, with `VITE_PMTILES_URL` override/opt-out), and preconnected to S3 in `index.html`.
- Added unit tests in `app/tests/mapPreload.test.ts` verifying TopoJSON spatial coverage parity, inline TileJSON patching, initial tile URL calculation, and `pmtiles://` source rewriting.

## 2026-12-12 - Keep light-mode zone boundaries continuous (synced from main `a5c14ba`)

- Removed the `[3, 1]` `line-dasharray` from `ZONE_OUTLINE_LAYER_ID` in light mode (`app/src/features/map/wardLayers.ts`) so adjacent GCC zone boundaries render as clean continuous strokes instead of fragmented, out-of-phase dashes.

## 2026-12-12 - Explicit capability gate for static vs. API-backed builds

- Added `app/src/features/issues/issueConfig.ts` (`resolveIssueConfig`, `ISSUE_CONFIG`) so issue reporting activates only when `VITE_API_BASE_URL` is a valid HTTP(S) URL (matching HTTPS safety on HTTPS pages) and `VITE_ENABLE_ISSUES` is not disabled.
- Removed the hardcoded `http://127.0.0.1:3001` fallback from `issueApi.ts` so static deployments without an API URL cleanly skip issue layer setup, API polling, and issue overlays instead of raising network errors.
- Lazy-loaded issue overlay components and `issues.css` behind `ISSUE_CONFIG.enabled` via `IssueOverlays.tsx`, and added Node unit tests in `app/tests/issueConfig.test.ts` (`npm --prefix app test`).
- Fixed `backend/src/seedWards.ts` record keys (`ward_id`, `zone_id`) to match PostgreSQL `jsonb_to_recordset` columns and verified PostGIS 3.7 migration, 200-ward seeding, and end-to-end API spatial routing.
- Improved issue location & pin UX: added coarse geolocation fallback and distinct permission/unavailable messages in `IssueReportPanel.tsx`, added `crosshair` cursor, Escape-to-cancel, compact mobile pin mode, and draggable issue markers (`dragend` sync) in `ChennaiMap.tsx`.
- Added client-side GCC ward coverage verification (`gccCoverage.ts`) so browser geolocation or pins outside Greater Chennai Corporation limits immediately inform users they are ineligible to post an issue and disable submission, plus distinct handling for denied/timeout/insecure/unexpected geolocation exceptions and fresh `maximumAge: 0` manual retries.
- Centered map bounds (`CHENNAI_CENTER = [80.2328, 13.0436]`) with a 25 km periphery radius (`computePeripheryBounds`, `minimumZoom: 10`) blocking wide zoom-out beyond Chennai, and added parallel HTML preloads + `mapPreload.ts` to remove fresh-cache initial-load waterfalls.
- Extracted pure location banner and pin-mode transition logic into `app/src/features/issues/issueLocationState.ts`, locked initial auto-geolocation to panel mount (`useRef`) with `manualPinSelectedRef` error guarding, removed false `'denied'` status when canceling pin placement, rejected low-accuracy network/IP geolocation fixes (`> 2000 m`, e.g. metro centroid fallback) with a persistent `'imprecise'` warning, suppressed the transient bottom `locationRequired` hint while `'requesting'` so `"Use my location"` never flashes it, and removed duplicate light-theme warning CSS in `issues.css` (with unit tests in `app/tests/issueLocationState.test.ts`).

## 2026-12-03 - Sync ticket-processing MVP with main performance pipeline

- Merged `main` (`a994dce`) into `feature/ticket-processing-mvp`, retaining lazy MapLibre/map chunking, 6-decimal `.json` browser ward/zone data, constrained basemap tile bounds, and confirmed Ward 109 profiles.
- Preserved `ISSUE_SOURCE_ID` and its cluster/point layers (`ISSUE_CLUSTER_LAYER_ID`, `ISSUE_CLUSTER_COUNT_LAYER_ID`, `ISSUE_POINT_LAYER_ID`) above ward/basemap layers across Dark ↔ Light theme switches in `ChennaiMap.tsx`.
- Isolated issue panel, legend, and error CSS (including light-mode and mobile rules) into `app/src/features/issues/issues.css` to minimize shared-file conflict surface in `App.css`, and wrapped the mobile header button row for all four controls.

## 2026-12-12 - Sync 25 km bounds & preload release from main

- Merged `main` (`b3677b3`, carrying the 25 km Chennai bounds lock and parallel resource preloading cleanly onto `main`) back into `feature/ticket-processing-mvp` to keep future branch merges conflict-free.

## 2026-11-27 - Prevent dark basemap layers obscuring overlays

- Keep all basemap geometry below ward and zone overlays, with symbol labels above them, so dark-style roads and buildings cannot cover parts of the boundaries.

## 2026-11-27 - Keep dark-mode zone boundaries continuous

- Remove the dark-mode dash pattern that made zone boundaries look fragmented; preserve the light-mode pattern and main-branch ward selection opacity.

## 2026-11-27 - Match dark-mode overlays to main

- Restore the main branch's dashed zone boundary and selected-ward fill opacity in dark mode.

## 2026-11-27 - Bound map navigation and basemap tile requests

- Restrict map navigation to the agreed Chennai-area rectangle and zoom range.
- Apply the same extent to raster/vector tile sources so tiles outside the viewer area are not requested.

## 2026-11-27 - Preserve browser geometry precision optimization

- Regenerate browser ward and zone copies at six decimal places while keeping source extracts and canonical geometry at full precision.

## 2026-11-27 - Enable CDN compression for browser map data

- Serve unchanged browser-ready GeoJSON using `.json` filenames so Render assigns a JSON content type and applies its automatic Brotli compression.
- Update map URLs and data-generation scripts; canonical and source data remain unchanged.

## 2026-11-27 - Refine dark-mode boundary rendering

- Use a continuous dark-mode zone boundary and strengthen the selected ward fill to prevent detailed basemap lines from making overlays appear broken.
- Leave light-mode styling and all boundary data unchanged.

## 2026-11-24 — Confirmed Ward 109 locality from GCC sources

- Corrected Ward 109 from Gopalapuram to Choolaimedu in the supplied candidate list and ward profile data.
- Added GCC Gazette and School Location Service references; the generator now promotes explicitly sourced locality confirmations while preserving candidate status for other labels.

## 2026-11-24 - Local issue-reporting scope expansion

- Expanded the approved milestone from map-only to include anonymous local issue submission, with required browser/manual coordinates, one private image, four user-selected categories, receipt confirmation, and clustered issue pins.
- Added a loopback-only Express/TypeScript API with PostgreSQL/PostGIS schema, GiST-indexed ward/report geometries, viewport issue queries, and `ST_Covers` ward assignment using the canonical 2025 GCC boundaries.
- Kept photos in private local storage behind an adapter; cloud deployment and direct-to-object-storage uploads remain future scope.
- Added a classifier adapter contract only. YOLO model selection, weights, inference, and validation are deferred to a separate decision; no model predictions are simulated.
- Updated `AGENTS.md`, `docs/Context.md`, `docs/Architecture.md`, and the app/backend setup guides to record the scope change and local-only boundary.

## 2026-11-24 - Preserve map labels and tiles during theme changes

- Insert ward and zone boundaries below basemap symbol labels so zone graphics no longer obscure locality names.
- Preserve unchanged vector/raster basemap sources through theme style diffs to reuse tile data, and ignore map clicks while style transitions temporarily remove interactive layers.

## 2026-11-24 - Theme switching and mobile map controls

- Preserve the loaded ward and zone GeoJSON sources and overlay layers across basemap theme changes, register style readiness before swapping, and ignore stale callbacks so overlays remain visible without refetching or reparsing boundary data.
- Reflow mobile header controls into a contained two-row layout so Return to Chennai remains visible.
- Fit the ward extent inside the viewport area not covered by the header or ward card when returning to Chennai.

## 2026-11-24 - Fix map canvas sizing after lazy loading

- Restored explicit full-shell positioning and dimensions for the MapLibre canvas container. Its asynchronously loaded stylesheet had overridden the app's lower-specificity canvas rule, collapsing the map area to zero height while leaving surrounding UI visible.

## 2026-11-24 - Initial-load and navigation performance

- Split the React map feature and MapLibre runtime into lazy-loaded application chunks.
- Deferred all four static authority JSON datasets until the first ward is selected and cached the loaded records.
- Added ward and zone setup at basemap `style.load` instead of waiting for the basemap's full `load` event.
- Added a documented Chennai-periphery navigation envelope covering Chennai and the immediate Chengalpattu, Kanchipuram, and Tiruvallur context, with constrained pan and zoom.
- Theme changes now update the basemap style and reapply ward/zone layers without recreating the MapLibre map instance.

## 2026-11-09 — Rendering performance optimization and professional icon polish

- Optimized map hover event handling: transitioned from full-canvas mousemove and synchronous `queryRenderedFeatures` to layer-targeted event listener (`map.on('mousemove', WARD_FILL_LAYER_ID)`) with `requestAnimationFrame` batching and early returns.
- Eliminated GPU line re-tessellation lag: fixed ward boundary `line-width` to a constant `1.0px` and moved dynamic hover/selection state feedback to GPU-accelerated shader properties (`line-color` and `line-opacity`).
- Removed costly `backdrop-filter: blur(...)` compositing overhead across the WebGL map canvas, substituting crisp, lightweight solid semi-translucent backings with `contain: layout style` and hardware acceleration hints.
- Replaced informal emojis across header, switches, contacts, and avatar fallbacks with sleek, accessible vector SVG icons (`CivicLogoIcon`, `SunIcon`, `MoonIcon`, `ResetViewIcon`, `PhoneIcon`, `MailIcon`, `AvatarSilhouette`).
- Replaced emoji indicators on language switch with clean textual uppercase locale pills (`EN` / `தமிழ்`).


## 2026-10-31 — Bilingual Tamil and English support

- Enabled permanent dual-language place and region labels on the vector basemap (English on primary line, Tamil directly below).
- Added Noto Sans Tamil typography via Google Fonts and integrated it into the global CSS font-family cascade.
- Added a header language toggle button (English / தமிழ்) with persistent localStorage state.
- Localized all UI text across header, counters, buttons, empty states, and ward cards (including GCC 15 zone names in Tamil).

## 2026-10-31 — Ward card streamlining and layout consistency

- Removed the dismiss close button from the ward card in favour of direct map/ward click navigation.
- Unified the ward title into a single concise header line: Ward [ID] [LocalityName].
- Restored councillor photo to a 50% border-radius circular avatar.
- Removed redundant bottom horizontal bars to ensure clean, unobstructed vertical navigation.

## 2026-10-31 — Header and footer dimensional scaling & theme toggle integration

- Scaled header bar height to 7rem (2x) and footer bar height to 4.375rem (1.75x) with adjusted padding.
- Re-anchored the floating selected-ward panel and map status indicator to maintain clean offsets and prevent visual overlap.
- Integrated persistent light/dark theme toggle into the top navigation header bar alongside brand identity and search placeholder.
- Updated responsive rules for mobile viewports maintaining proportionate bar sizing.

## 2026-10-29 — Standardised Montserrat typography across app and map layers

- Configured Google Fonts preconnect and Montserrat font weights (300 to 900) in index.html.
- Updated base global root styles in index.css to default to Montserrat across all UI elements, cards, and buttons.
- Dynamically updated basemap vector style glyphs stack to OpenMapTiles Montserrat PBF glyphs, ensuring map place names, roads, and regions render in Montserrat.
- Noted in project documentation that Montserrat is the current baseline typeface and will be iterated in future milestones.

## 2026-10-29 — Redesigned ward card with clean civic hierarchy

- Replaced the flat-text layout with structured visual tiers for instant readability (Hero identifier -> Elected Councillor -> Zone Admin -> Assembly & MLA).
- Added direct action contact pills (call and email) with phone-number formatting for councillors.
- Designed compact two-column tiles for Zonal Administration (Committee Chairman & Zonal Officer).
- Formatted Assembly Constituency and MLA as a dedicated legislative record with clear party and AC badges.
- Retained full fidelity of verified data without guessing or inventing unconfirmed details.

## 2026-10-29 — Vector basemap with dark theme and high-detail road rendering

- Replaced raster tiles with OpenFreeMap Dark Vector Map style (zero API keys, zero watermarks).
- Enabled complete vector rendering of roads, highways, secondary streets, water bodies, and building footprints at all zoom levels.
- Recalibrated ward polygons with translucent cool-dark fills to ensure street-level details and road grids show through clearly.
- Enhanced zone boundaries with a dual-layer treatment: a dark casing underlay and a high-visibility dash-pattern cyan-teal line (#00e5c8) for unmistakable demarcation of GCC zones.
- Updated map shell, brand banner, and cards with dark translucent styling and backdrop blur.

## 2026-10-21 — Map foundation initialised

- Established the map-only MVP scope and data-handling rules.
- Added the repository data-pipeline folders for source and canonical ward geometry.
- Added the initial frontend map feature structure and configurable map settings.
- No civic issue, reporting, backend, or fabricated data functionality was added.

## 2026-10-21 — Repeatable ward-boundary ingestion added

- Added a Node-based extraction and validation script for GCC Feature Service layer 2.
- The workflow preserves an EPSG:32644 source response, requests a real server-side EPSG:4326 transformation, then produces canonical and browser-ready GeoJSON.

## 2026-10-25 — Councillor-data research brief added

- Added `CURRENT_SETUP_AND_COUNCILLOR_DATA_PLAN.txt`, documenting the current static-only architecture, official GCC council directory research, and a review-first refresh strategy.
- No councillor data, UI, backend, or map-theme change was implemented.

## 2026-10-25 — Static ward and representative data collected

- Added source snapshots and generated canonical/browser-ready JSON for 200 ward profiles, 200 councillor records, 15 zone profiles, and 32 Assembly Constituencies with 2026 ECI winners.
- Ward labels are all marked candidate; GCC 2025 supplies confirmed zone membership for all 200.
- GCC lists 192 active councillors, four explicit vacancies, and four wards without a councillor-labelled entry; 15 zone committee chairmen and 10 Zonal Officers are listed.
- Ward-to-Assembly links are populated for the 108 wards that have GCC ac_no attributes. The other 92 remain explicitly unmapped pending an official crosswalk.
- No ward-card UI, backend, or issue-reporting feature was added.

## 2026-10-29 — Unified map theme and graphical zone boundaries

- Switched the default raster basemap from standard OpenStreetMap tiles to Carto Voyager (no labels), eliminating default yellow tinting in favour of a clean, neutral, restrained canvas.
- Updated ward fill and stroke styling to a single-theme palette:
  - Deep teal (`#005954`) for selected ward.
  - Mid teal (`#1d827b`) for hover interactions.
  - Pale blue-green / cool gray (`#d8ebe7`) for neutral ward fills.
  - Darker teal (`#003834`) for boundary strokes.
- Added topological zone-boundary generation via `scripts/build-zone-boundaries.mjs`, deriving clean boundary linestrings between GCC zones directly from canonical ward geometries without modifying raw source data.
- Added a dedicated zone boundary overlay layer (`gcc-zones-outline`) with darker, theme-harmonised lines (`#003834`, width 2.4px) distinguishing GCC zones.
- Updated documentation in `docs/Context.md` and `docs/Architecture.md`.


- Connected the selected-ward panel to the browser-ready ward, councillor, zone, and Assembly Constituency JSON datasets.
- Added candidate-label asterisks, councillor status/contact/photo display, zone committee chairman and Zonal Officer details, and MLA records where a ward-to-AC link exists.
- Kept the map usable if authority JSON fails to load, and made unmapped Assembly links explicit instead of guessing.
- Production build completed successfully; Vite reports the existing large JavaScript chunk warning.
