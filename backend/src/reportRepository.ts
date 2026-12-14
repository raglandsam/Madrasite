import type { Pool } from 'pg'
import type {
  CreateReportInput,
  IssueBounds,
  IssueFeatureCollection,
  ReportReceipt,
  WardMatchStatus,
} from './contracts.js'

type WardMatchRow = { ward_id: string }
type InsertedReportRow = {
  id: string
  category: ReportReceipt['category']
  created_at: Date
  ward_match_status: WardMatchStatus
}

export interface ReportRepository {
  create(input: CreateReportInput): Promise<ReportReceipt>
  list(bounds: IssueBounds): Promise<IssueFeatureCollection>
  health(): Promise<void>
}

export class OutsideWardCoverageError extends Error {
  constructor() {
    super('The selected location is outside the available Greater Chennai Corporation ward boundaries.')
    this.name = 'OutsideWardCoverageError'
  }
}

export function createReportRepository(pool: Pool): ReportRepository {
  return {
    async create(input) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const matches = await client.query<WardMatchRow>(
          `SELECT ward_id
           FROM wards
           WHERE ST_Covers(
             geom,
             ST_SetSRID(ST_MakePoint($1, $2), 4326)
           )
           ORDER BY ward_id`,
          [input.longitude, input.latitude],
        )

        if (matches.rowCount === 0) throw new OutsideWardCoverageError()

        const wardMatchStatus: WardMatchStatus = matches.rowCount === 1 ? 'matched' : 'boundary_ambiguous'
        const wardId = matches.rowCount === 1 ? matches.rows[0]?.ward_id ?? null : null
        const result = await client.query<InsertedReportRow>(
          `INSERT INTO reports (
             id, category, location, ward_id, ward_match_status,
             location_accuracy_m, photo_storage_key
           )
           VALUES (
             $1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography,
             $5, $6, $7, $8
           )
           RETURNING id, category, created_at, ward_match_status`,
          [
            input.id,
            input.category,
            input.longitude,
            input.latitude,
            wardId,
            wardMatchStatus,
            input.locationAccuracyM,
            input.photoStorageKey,
          ],
        )
        await client.query('COMMIT')

        const report = result.rows[0]
        if (!report) throw new Error('Report insert did not return a receipt.')
        return {
          id: report.id,
          category: report.category,
          createdAt: report.created_at.toISOString(),
          wardMatchStatus: report.ward_match_status,
        }
      } catch (error) {
        try {
          await client.query('ROLLBACK')
        } catch (rollbackError) {
          console.error('Failed to roll back issue report transaction.', rollbackError)
        }
        throw error
      } finally {
        client.release()
      }
    },

    async list(bounds) {
      const result = await pool.query<{
        id: string
        longitude: number
        latitude: number
        category: ReportReceipt['category']
        ward_id: string | null
        created_at: Date
      }>(
        `SELECT
           id,
           ST_X(location::geometry) AS longitude,
           ST_Y(location::geometry) AS latitude,
           category,
           ward_id,
           created_at
         FROM reports
         WHERE location && ST_MakeEnvelope($1, $2, $3, $4, 4326)::geography
         ORDER BY created_at DESC, id
         LIMIT 2001`,
        [bounds.west, bounds.south, bounds.east, bounds.north],
      )

      const truncated = result.rows.length > 2000
      return {
        type: 'FeatureCollection',
        truncated,
        features: result.rows.slice(0, 2000).map((report) => ({
          type: 'Feature',
          id: report.id,
          geometry: {
            type: 'Point',
            coordinates: [report.longitude, report.latitude],
          },
          properties: {
            category: report.category,
            wardId: report.ward_id,
            createdAt: report.created_at.toISOString(),
          },
        })),
      }
    },

    async health() {
      await pool.query('SELECT 1')
    },
  }
}
