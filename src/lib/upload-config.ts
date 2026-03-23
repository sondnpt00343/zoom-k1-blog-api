import fs from 'node:fs'
import path from 'node:path'

export function getUploadDir(): string {
  const dir = process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), 'uploads')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

export function getPublicBaseUrl(): string {
  const raw = process.env.PUBLIC_API_URL?.trim()
  if (raw) {
    return raw.replace(/\/$/, '')
  }
  const port = process.env.PORT?.trim() || '4000'
  return `http://localhost:${port}`
}
