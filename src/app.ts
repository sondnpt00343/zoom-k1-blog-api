import cors from 'cors'
import type { CorsOptions } from 'cors'
import express from 'express'
import helmet from 'helmet'
import { getUploadDir } from './lib/upload-config.js'
import { errorHandler, notFoundHandler } from './middleware/error-handler.js'
import v1Router from './routes/v1/index.js'

function parseCorsOrigin(): CorsOptions['origin'] {
  const raw = process.env.CORS_ORIGIN
  if (raw == null || raw.trim() === '') {
    return true
  }
  const origins = raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0)
  if (origins.length === 0) {
    return true
  }
  if (origins.length === 1) {
    return origins[0]!
  }
  return origins
}

export function createApp() {
  const app = express()
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  )
  app.use(
    cors({
      origin: parseCorsOrigin(),
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '1mb' }))

  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })

  const uploadDir = getUploadDir()
  app.use('/uploads', express.static(uploadDir))

  app.use('/api/v1', v1Router)

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
