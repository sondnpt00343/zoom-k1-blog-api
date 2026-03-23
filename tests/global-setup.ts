import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
config({ path: resolve(root, '.env.test'), override: true })

export default async function globalSetup() {
  if (!process.env.DATABASE_URL) {
    config({ path: resolve(root, '.env.test'), override: true })
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL missing: use .env.test or node --env-file=.env.test')
  }
  execSync('npx prisma migrate deploy', {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env },
  })
}
