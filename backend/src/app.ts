import { randomUUID } from 'node:crypto'
import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import multer from 'multer'
import { fileTypeFromBuffer } from 'file-type'
import { z } from 'zod'
import { ISSUE_CATEGORIES } from './categories.js'
import type { IssueBounds } from './contracts.js'
import { OutsideWardCoverageError, type ReportRepository } from './reportRepository.js'
import type { PhotoStorage } from './photoStorage.js'

const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const MIME_EXTENSIONS = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

const numericField = (min: number, max: number) => z.preprocess(
  (value) => typeof value === 'string' && value.trim() === '' ? Number.NaN : value,
  z.coerce.number().finite().min(min).max(max),
)

const submissionSchema = z.object({
  longitude: numericField(-180, 180),
  latitude: numericField(-90, 90),
  accuracy: z.union([z.literal(''), z.coerce.number().finite().min(0)]).optional(),
  category: z.enum(ISSUE_CATEGORIES),
})

export type AppDependencies = {
  reports: ReportRepository
  photos: PhotoStorage
  allowedOrigins?: string[]
}

export function createApp({ reports, photos, allowedOrigins = [] }: AppDependencies) {
  const app = express()
  const origins = new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...allowedOrigins,
  ])
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
  })

  app.disable('x-powered-by')
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.has(origin)) {
        callback(null, true)
      } else {
        callback(Object.assign(new Error('Origin is not allowed by the local API CORS policy.'), { status: 403 }))
      }
    },
  }))
  app.use(express.json({ limit: '16kb' }))

  app.get('/api/health', async (_request, response, next) => {
    try {
      await reports.health()
      response.json({ status: 'ok' })
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/issues', async (request, response, next) => {
    const values = typeof request.query.bbox === 'string'
      ? request.query.bbox.split(',').map(Number)
      : []
    const [west, south, east, north] = values
    const validBounds =
      values.length === 4 &&
      values.every(Number.isFinite) &&
      west !== undefined &&
      south !== undefined &&
      east !== undefined &&
      north !== undefined &&
      west >= -180 &&
      east <= 180 &&
      west < east &&
      south >= -90 &&
      north <= 90 &&
      south < north
    if (!validBounds) {
      response.status(400).json({ error: 'bbox must be west,south,east,north within WGS84 bounds.' })
      return
    }

    try {
      response.json(await reports.list({ west, south, east, north }))
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/issues', upload.single('photo'), async (request, response, next) => {
    const parsed = submissionSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ error: 'A valid WGS84 location and issue category are required.', details: parsed.error.flatten().fieldErrors })
      return
    }
    if (!request.file) {
      response.status(400).json({ error: 'Exactly one photo is required.' })
      return
    }

    let detectedType
    try {
      detectedType = await fileTypeFromBuffer(request.file.buffer)
    } catch (error) {
      next(error)
      return
    }
    if (!detectedType) {
      response.status(415).json({ error: 'The uploaded file is not a supported JPEG, PNG, or WebP image.' })
      return
    }
    const extension = MIME_EXTENSIONS.get(detectedType.mime)
    if (!extension || detectedType.mime !== request.file.mimetype) {
      response.status(415).json({ error: 'The uploaded photo must be a JPEG, PNG, or WebP image with a matching file type.' })
      return
    }

    const id = randomUUID()
    let photoKey: string | undefined
    try {
      photoKey = await photos.put(id, extension, request.file.buffer)
      const accuracy = parsed.data.accuracy
      const receipt = await reports.create({
        id,
        category: parsed.data.category,
        longitude: parsed.data.longitude,
        latitude: parsed.data.latitude,
        locationAccuracyM: accuracy === undefined || accuracy === '' ? null : accuracy,
        photoStorageKey: photoKey,
      })
      response.status(201).json(receipt)
    } catch (error) {
      if (photoKey) {
        try {
          await photos.delete(photoKey)
        } catch (cleanupError) {
          console.error('Failed to remove a photo after report creation failed.', cleanupError)
        }
      }
      if (error instanceof OutsideWardCoverageError) {
        response.status(422).json({ error: error.message })
        return
      }
      next(error)
    }
  })

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
      response.status(status).json({
        error: error.code === 'LIMIT_FILE_SIZE'
          ? 'The photo must be no larger than 10 MiB.'
          : 'Exactly one photo is allowed.',
      })
      return
    }
    if (error instanceof Error && 'status' in error && error.status === 403) {
      response.status(403).json({ error: error.message })
      return
    }
    console.error('Unhandled API error.', error)
    response.status(500).json({ error: 'The report could not be processed. Check the local API logs.' })
  }
  app.use(errorHandler)
  return app
}
