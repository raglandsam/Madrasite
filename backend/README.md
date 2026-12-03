# Madrasite local API

This is the loopback-only issue API for local development. It uses Express/TypeScript, PostgreSQL/PostGIS, and private local photo storage. It is not configured for cloud deployment or public internet exposure.

## Prerequisites

- Node.js 22 or later
- PostgreSQL with the PostGIS extension available
- GCC 2025 canonical ward GeoJSON at `../data/wards/canonical/gcc-ward-boundaries-2025.geojson`

Create a local PostGIS database and a database role using your local PostgreSQL administration method. Keep the connection string in an ignored `backend/.env`; never commit credentials.

## Setup and run

```powershell
Copy-Item .env.example .env
npm install
npm run db:migrate
npm run db:seed-wards
npm run dev
```

The seed command imports all 200 verified ward geometries from the canonical EPSG:4326 GeoJSON and fails rather than silently seeding an incomplete or malformed dataset. Original source and canonical GeoJSON are not altered.

The API listens on `127.0.0.1:3001`. Start the frontend separately with `cd ../app; Copy-Item .env.example .env; npm install; npm run dev`. The default frontend API URL is `http://127.0.0.1:3001`.

## API contract

- `GET /api/health` checks the database connection.
- `GET /api/issues?bbox=west,south,east,north` returns a viewport-bounded GeoJSON FeatureCollection. The response includes coordinates, category, ward ID when unambiguous, and creation time; it never includes a photo URL.
- `POST /api/issues` accepts multipart fields `longitude`, `latitude`, `accuracy` (optional), `category`, and exactly one `photo`. It returns a receipt after the photo is stored and the report transaction commits.

Supported categories are `garbage`, `potholes`, `damaged_poles`, and `water_logging`. Images must be JPEG, PNG, or WebP, match their detected file signature, and be no larger than 10 MiB.

The database uses `ST_Covers` for ward matching. A point matching multiple ward polygons is retained as boundary-ambiguous without assigning a ward; a point outside the loaded ward set is rejected. Reports without coordinates are rejected.

## Photo storage and YOLO boundary

`PhotoStorage` is the storage seam. The current implementation stores photos under `PHOTO_STORAGE_DIR`, outside the public web root, and exposes no route to fetch them. Files are local to the account running the API; this is not multi-user access control. A hosted phase can replace this adapter with private object storage and signed direct uploads.

`IssueClassifier` is an unconfigured future adapter contract. Report creation does not invoke it. Model weights, training/evaluation data, accuracy targets, and YOLO inference require a separate approved plan; predictions must be suggestions confirmed by the submitter.

## Verification

```powershell
npm test
npm run build
```
