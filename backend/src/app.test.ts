import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from './app.js'
import { UnconfiguredIssueClassifier } from './classifier.js'
import type { CreateReportInput, IssueBounds, IssueFeatureCollection, ReportReceipt } from './contracts.js'
import { OutsideWardCoverageError, type ReportRepository } from './reportRepository.js'
import type { PhotoStorage } from './photoStorage.js'

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
  'base64',
)

function createTestApp(createReport?: ReportRepository['create']) {
  const created: CreateReportInput[] = []
  const storedPhotos: Buffer[] = []
  const deletedKeys: string[] = []
  const collection: IssueFeatureCollection = { type: 'FeatureCollection', features: [], truncated: false }
  const reports: ReportRepository = {
    async create(input): Promise<ReportReceipt> {
      created.push(input)
      if (createReport) return createReport(input)
      return {
        id: input.id,
        category: input.category,
        createdAt: '2026-01-01T00:00:00.000Z',
        wardMatchStatus: 'matched',
      }
    },
    async list(_bounds: IssueBounds) {
      return collection
    },
    async health() {},
  }
  const photos: PhotoStorage = {
    async put(_id, _extension, contents) {
      storedPhotos.push(contents)
      return 'private-photo-key'
    },
    async delete(key) {
      deletedKeys.push(key)
    },
  }
  return { app: createApp({ reports, photos }), created, storedPhotos, deletedKeys }
}

test('submission requires coordinates, a known category, and exactly one supported image', async () => {
  const { app, created, storedPhotos } = createTestApp()
  const response = await request(app)
    .post('/api/issues')
    .field('category', 'garbage')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/png' })

  assert.equal(response.status, 400)
  assert.equal(created.length, 0)
  assert.equal(storedPhotos.length, 0)
})

test('creates a receipt without exposing the private photo key', async () => {
  const { app, created, storedPhotos } = createTestApp()
  const response = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '13.0827')
    .field('accuracy', '12.5')
    .field('category', 'damaged_poles')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/png' })

  assert.equal(response.status, 201)
  assert.equal(response.body.category, 'damaged_poles')
  assert.equal(typeof response.body.id, 'string')
  assert.equal(created[0]?.longitude, 80.2707)
  assert.equal(created[0]?.latitude, 13.0827)
  assert.equal(created[0]?.locationAccuracyM, 12.5)
  assert.equal(storedPhotos.length, 1)
  assert.equal(JSON.stringify(response.body).includes('private-photo-key'), false)
  assert.equal(JSON.stringify(response.body).includes('photo'), false)
})

test('returns only issue marker data for a valid map bounding box', async () => {
  const { app } = createTestApp()
  const response = await request(app).get('/api/issues?bbox=80.1,13.0,80.4,13.2')
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { type: 'FeatureCollection', features: [], truncated: false })
})

test('rejects invalid map bounds', async () => {
  const { app } = createTestApp()
  const response = await request(app).get('/api/issues?bbox=181,13,180,14')
  assert.equal(response.status, 400)
})

test('rejects browser requests from origins outside the local allowlist', async () => {
  const { app } = createTestApp()
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'https://untrusted.example')

  assert.equal(response.status, 403)
})

test('rejects blank or out-of-range coordinates and unknown categories', async () => {
  const { app, created } = createTestApp()
  const blankLocation = await request(app)
    .post('/api/issues')
    .field('longitude', '')
    .field('latitude', '13.0827')
    .field('category', 'garbage')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/png' })
  const outOfRange = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '91')
    .field('category', 'garbage')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/png' })
  const invalidCategory = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '13.0827')
    .field('category', 'made_up')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/png' })

  assert.equal(blankLocation.status, 400)
  assert.equal(outOfRange.status, 400)
  assert.equal(invalidCategory.status, 400)
  assert.equal(created.length, 0)
})

test('rejects a photo whose bytes do not match its declared image type', async () => {
  const { app, created, storedPhotos } = createTestApp()
  const response = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '13.0827')
    .field('category', 'garbage')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/jpeg' })

  assert.equal(response.status, 415)
  assert.equal(created.length, 0)
  assert.equal(storedPhotos.length, 0)
})

test('rejects photos larger than 10 MiB', async () => {
  const { app, created, storedPhotos } = createTestApp()
  const oversizedPhoto = Buffer.alloc(10 * 1024 * 1024 + 1)
  const response = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '13.0827')
    .field('category', 'garbage')
    .attach('photo', oversizedPhoto, { filename: 'issue.png', contentType: 'image/png' })

  assert.equal(response.status, 413)
  assert.equal(created.length, 0)
  assert.equal(storedPhotos.length, 0)
})

test('rejects more than one photo', async () => {
  const { app, created, storedPhotos } = createTestApp()
  const response = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '13.0827')
    .field('category', 'garbage')
    .attach('photo', png, { filename: 'first.png', contentType: 'image/png' })
    .attach('photo', png, { filename: 'second.png', contentType: 'image/png' })

  assert.equal(response.status, 400)
  assert.equal(created.length, 0)
  assert.equal(storedPhotos.length, 0)
})

test('removes the private photo when the selected point is outside ward coverage', async () => {
  const { app, deletedKeys } = createTestApp(async () => {
    throw new OutsideWardCoverageError()
  })
  const response = await request(app)
    .post('/api/issues')
    .field('longitude', '80.2707')
    .field('latitude', '13.0827')
    .field('category', 'garbage')
    .attach('photo', png, { filename: 'issue.png', contentType: 'image/png' })

  assert.equal(response.status, 422)
  assert.equal(response.body.error.includes('outside'), true)
  assert.deepEqual(deletedKeys, ['private-photo-key'])
})

test('unconfigured classifier fails explicitly instead of returning a fabricated suggestion', async () => {
  const classifier = new UnconfiguredIssueClassifier()
  await assert.rejects(classifier.suggestCategory(png), /Issue classifier is not configured/)
})
