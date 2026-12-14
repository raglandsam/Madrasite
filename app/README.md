# Madrasite map application

The current Madrasite milestone includes an interactive Chennai ward map and a local-only issue-reporting MVP. Reports require a coordinate, one photo, and a user-selected category. See `../docs/Context.md` and `../docs/Architecture.md` for scope and data-handling rules.

## Run locally

```powershell
npm install
npm run dev
```

Copy `.env.example` to `.env` to enable local issue reporting (`VITE_API_BASE_URL=http://127.0.0.1:3001`). When `VITE_API_BASE_URL` is unset (for example in static-only deployments) or `VITE_ENABLE_ISSUES=false`, the app runs cleanly in map-only mode with issue UI, layers, and API requests disabled.

## Local issue API

Start the backend separately; setup instructions are in `../backend/README.md`. The report form asks for browser location first and supports a manual pin when permission is denied. Original photos stay on the local machine and are not shown on the issue map.

## Repository guidance

Read the repository-level `../AGENTS.md`, `../docs/Context.md`, and `../docs/Architecture.md` before making product changes.

## Map data

Validated browser-ready ward geometry will be stored under `public/data/wards/`. Its source and canonical forms live outside this app in `../data/wards/`.
