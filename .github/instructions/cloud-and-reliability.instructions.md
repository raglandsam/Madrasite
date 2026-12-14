---
name: Madrasite cloud, migration, and reliability standards
description: Portability, exact cloud migration paths, credit/free-tier strategy, and long-term reliability/scalability engineering rules for Madrasite.
applyTo: '**/*'
---

# Madrasite Cloud, Migration & Long-Term Reliability Guide

Use this guide alongside `.github/instructions/development rules.instructions.md`, `docs/Context.md`, and `docs/Architecture.md`.

## 1. Current Cloud Hosting & Credit Strategy

Avoid permanent vendor lock-in while taking advantage of available credits and zero-egress free tiers:

- **Frontend static hosting (live):** **Render Static Site** serving `app/dist` (`main` branch). Builds with `VITE_API_BASE_URL` unset until the backend API is hosted over HTTPS.
- **Map vector tiles (`.pmtiles` — target):** **Cloudflare R2** (`10 GB` storage + `10M` Class B reads/month + **$0 egress fees** on the permanent free tier). A clipped Chennai-only `.pmtiles` archive (~25–60 MB) stays free indefinitely without relying on expiring credits or rate-limited public OpenFreeMap servers.
  - Configurable in `app/src/features/map/mapConfig.ts` via env vars (`VITE_PMTILES_URL` / `VITE_BASEMAP_STYLE_URL_*`) — never hardcoded in components.
  - Any S3-compatible CDN bucket (R2 or AWS S3 + CloudFront) must allow `GET`/`HEAD` CORS with `AllowedHeaders: ["Range"]` and `ExposeHeaders: ["Accept-Ranges", "Content-Range", "Content-Length", "ETag"]` so MapLibre/PMTiles Range requests work in browsers.
- **Backend API + PostGIS + Private Photos (target — use `$120` AWS credits during build/validation):**
  - Region: **`ap-south-1` (Mumbai)** (closest AWS region to Chennai).
  - Compute: **AWS App Runner** (or single **Lightsail / EC2 `t4g.small`** container host running stateless Express on `PORT`, binding `HOST=0.0.0.0` in cloud and `127.0.0.1` locally).
  - Database: **Amazon RDS for PostgreSQL (PostGIS extension enabled)** — `db.t4g.micro` (or Docker PostGIS on Lightsail/EC2 for ultra-low budget).
  - Private Issue Photos: **Amazon S3** private bucket (**Block all public access = ON**), accessed exclusively through the backend `PhotoStorage` adapter (`backend/src/photoStorage.ts`) using short-lived signed URLs or opaque server-side keys. Public issue responses must never return photo URLs.

---

## 2. Exact Migration Paths (Zero Code Rewrites)

Every external dependency stays behind an adapter or environment variable so migrating providers when credits expire takes configuration + data sync rather than an application rewrite:

### A. Object Storage Migration (`LocalPhotoStorage` ↔ `AWS S3` ↔ `Cloudflare R2` / `Backblaze B2`)
- **Code boundary:** Keep `PhotoStorage` (`put`, `delete`, and future `head`/`getSignedReadUrl`) in `backend/src/photoStorage.ts` using the standard `@aws-sdk/client-s3` S3 API with configurable `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_FORCE_PATH_STYLE`.
- **Exact migration steps (AWS S3 → Cloudflare R2 or another S3 host):**
  1. Create destination private bucket (`Block all public access = ON`).
  2. Sync existing objects keeping identical keys (`<reportId>.<ext>`):
     `rclone sync aws-s3:madrasite-photos r2:madrasite-photos` (or AWS CLI `aws s3 sync` with `--endpoint-url`).
  3. Update `S3_ENDPOINT`, `S3_REGION` (`auto` for R2), `S3_BUCKET`, and credentials in backend env.
  4. Verify `GET /api/health` and a test `POST /api/issues` write + failure-cleanup `delete`, then decommission the old bucket.
- **Exact migration steps (Map Tiles AWS S3 ↔ Cloudflare R2):**
  1. Upload `chennai.pmtiles` to the new bucket with public `GET`/`HEAD` + Range CORS headers.
  2. Update `VITE_PMTILES_URL` in Render env vars and trigger a static rebuild (zero app code edits).

### B. Database Migration (`Local PostGIS` ↔ `AWS RDS PostGIS` ↔ `Supabase / Neon / Docker PostGIS`)
- **Code boundary:** Database access uses standard `pg` SQL + PostGIS (`DATABASE_URL` with TLS `sslmode=require` in cloud) and idempotent SQL migrations (`backend/migrations/`). Never use RDS-proprietary APIs in app code.
- **Exact migration steps (RDS PostGIS → Neon / Supabase / VPS Docker PostGIS):**
  1. Provision target PostgreSQL instance (`>= 16`) and verify PostGIS: `CREATE EXTENSION IF NOT EXISTS postgis;`.
  2. Logical dump + restore preserving schema, enums (`issue_category`), GIST spatial indexes, and 200 canonical `wards`:
     - Export: `pg_dump "$SOURCE_DATABASE_URL" --format=custom --no-owner --no-acl -f madrasite.dump`
     - Import: `pg_restore --dbname="$TARGET_DATABASE_URL" --no-owner --no-acl --single-transaction madrasite.dump`
     - Verify row counts (`wards = 200`, `reports = <source_count>`) and spatial index usage (`EXPLAIN SELECT ... ST_Covers(...)`).
  3. Swap `DATABASE_URL` in backend env (plus optional `PG_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`), restart API, verify `/api/health`, then retire source DB.

### C. Compute Migration (`AWS App Runner / ECS` ↔ `Render Web Service` / `Fly.io` / `VPS Docker + Caddy`)
- **Code boundary:** Keep `backend/` a single stateless Node/TypeScript container (`Dockerfile`) listening on `process.env.PORT` and `process.env.HOST ?? '127.0.0.1'`, with graceful `SIGINT`/`SIGTERM` shutdown closing HTTP before `pool.end()`.
- **Exact migration steps:**
  1. Deploy the same container image + env vars (`DATABASE_URL`, `HOST=0.0.0.0`, `CORS_ORIGINS=https://madrasite.onrender.com`, `S3_*`) to the new host with TLS termination (`https://api.<domain>`).
  2. Confirm `/api/health` returns `200`, update `VITE_API_BASE_URL` on Render frontend (or DNS CNAME for `api.<domain>`), rebuild if URL changed, and tear down old compute.

---

## 3. Long-Term Reliability, Security & Scalability Engineering Standards

Agents modifying frontend, map data, or backend services MUST design for long-term correctness and mobile + desktop parity:

1. **Boundary & Geometry Integrity:**
   - Never simplify or overwrite canonical `data/wards/canonical/` or `data/wards/source/` exports (`AGENTS.md`). Browser optimizations (e.g., TopoJSON, PMTiles, quantized coordinates) live strictly in `app/public/` or tile artifacts generated repeatably by `scripts/`.
2. **Startup & Network Resilience (Frontend):**
   - Never block initial map construction on external third-party style servers (`tiles.openfreemap.org`) when local/inlined styles or edge-hosted assets can initialize frame 1 immediately.
   - Measure fresh-cache performance in headless Chromium (network waterfall, TTFB, FCP, interactive map ready) and test both **desktop** and **mobile (`<= 44rem`, touch + throttled network)** before claiming wins.
3. **API & Data Robustness (Backend):**
   - **Fail closed:** Missing required env vars, invalid coordinates, mismatched image magic bytes (`file-type`), invalid `CORS_ORIGINS`, or missing `wards` seed (`!= 200`) must reject immediately with explicit errors — never silently fall back to permissive defaults.
   - **Atomicity & Orphan Prevention:** Database transactions must roll back cleanly and trigger `PhotoStorage.delete` cleanup if persistence fails.
   - **Scale Guardrails:** Every spatial query (`GET /api/issues`, future `/api/issues/summary`) must use GIST-indexed bounding boxes/joins and explicit row/payload caps (`<= 2000` markers or SQL-aggregated summary counts). Add rate limiting, request size bounds, and connection pool timeouts (`connectionTimeoutMillis`, `statement_timeout`) before exposing to the public internet.
   - **Zero PII & Zero Photo Leakage:** Keep citizen submissions anonymous; never return storage keys, presigned URLs, or EXIF metadata in public API responses.
4. **Test & Change Discipline:**
   - Every new pure helper, state transition, config parser, or storage adapter requires automated unit/integration tests and a concise `docs/ChangeLogs.md` entry.
