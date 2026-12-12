import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Pool } from 'pg'

type WardFeature = {
  type: 'Feature'
  properties: { ward_id?: unknown; zone_id?: unknown }
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown[] }
}

type WardCollection = { type: 'FeatureCollection'; features: WardFeature[] }

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL is required.')

const sourcePath = resolve(process.cwd(), '../data/wards/canonical/gcc-ward-boundaries-2025.geojson')
const parsed: unknown = JSON.parse(await readFile(sourcePath, 'utf8'))
if (
  !parsed ||
  typeof parsed !== 'object' ||
  !('type' in parsed) ||
  parsed.type !== 'FeatureCollection' ||
  !('features' in parsed) ||
  !Array.isArray(parsed.features)
) {
  throw new Error(`Canonical ward data at ${sourcePath} is not a GeoJSON FeatureCollection.`)
}

const features = (parsed as WardCollection).features
const wards = features.map((feature) => {
  const wardId = feature.properties.ward_id
  const zoneId = feature.properties.zone_id
  if (typeof wardId !== 'string' || typeof zoneId !== 'string') {
    throw new Error('A canonical ward feature is missing its verified ward_id or zone_id.')
  }
  if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') {
    throw new Error(`Ward ${wardId} has unsupported geometry ${feature.geometry.type}.`)
  }
  return { ward_id: wardId, zone_id: zoneId, geometry: feature.geometry }
})

const uniqueWardIds = new Set(wards.map((ward) => ward.ward_id))
if (wards.length !== 200) {
  throw new Error(`Expected 200 validated GCC ward polygons, found ${wards.length}. Refusing to seed incomplete data.`)
}
if (uniqueWardIds.size !== 200) throw new Error('Canonical ward data contains duplicate ward IDs. Refusing to seed ambiguous data.')

const pool = new Pool({ connectionString, max: 1 })
try {
  const result = await pool.query(
    `INSERT INTO wards (ward_id, zone_id, geom)
     SELECT ward_id, zone_id,
       ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326))::geometry(MultiPolygon, 4326)
     FROM jsonb_to_recordset($1::jsonb) AS record(ward_id text, zone_id text, geometry jsonb)
     ON CONFLICT (ward_id) DO UPDATE
       SET zone_id = EXCLUDED.zone_id, geom = EXCLUDED.geom`,
    [JSON.stringify(wards)],
  )
  console.log(`Seeded ${result.rowCount ?? 0} GCC ward boundaries from ${sourcePath}.`)
} finally {
  await pool.end()
}
