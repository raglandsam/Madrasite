CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS wards (
  ward_id text PRIMARY KEY,
  zone_id text NOT NULL,
  geom geometry(MultiPolygon, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS wards_geom_gist_idx ON wards USING GIST (geom);

DO $$
BEGIN
  CREATE TYPE issue_category AS ENUM (
    'garbage',
    'potholes',
    'damaged_poles',
    'water_logging'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY,
  category issue_category NOT NULL,
  location geography(Point, 4326) NOT NULL,
  ward_id text REFERENCES wards (ward_id),
  ward_match_status text NOT NULL CHECK (
    ward_match_status IN ('matched', 'boundary_ambiguous')
  ),
  location_accuracy_m double precision CHECK (
    location_accuracy_m IS NULL OR location_accuracy_m >= 0
  ),
  photo_storage_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reports_location_gix ON reports USING GIST (location);
CREATE INDEX IF NOT EXISTS reports_created_at_idx ON reports (created_at DESC);
