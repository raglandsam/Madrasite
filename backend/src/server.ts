import 'dotenv/config'
import { Pool } from 'pg'
import { createApp } from './app.js'
import { createReportRepository } from './reportRepository.js'
import { LocalPhotoStorage } from './photoStorage.js'

const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is required. Copy backend/.env.example to backend/.env and configure a local PostGIS database.')
}

const pool = new Pool({ connectionString, max: 10 })
pool.on('error', (error) => console.error('Unexpected PostgreSQL pool error.', error))
await pool.query('SELECT PostGIS_Full_Version()')

const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const app = createApp({
  reports: createReportRepository(pool),
  photos: new LocalPhotoStorage(process.env.PHOTO_STORAGE_DIR ?? './var/photos'),
  allowedOrigins,
})

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Madrasite local API listening at http://127.0.0.1:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void pool.end().then(() => process.exit(0))
    })
  })
}
