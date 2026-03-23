import { PrismaMariaDb } from '@prisma/adapter-mariadb'
import { PrismaClient } from '../generated/prisma/client.js'

function createPrisma() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required')
  const adapter = new PrismaMariaDb(url)
  return new PrismaClient({ adapter })
}

export const prisma = createPrisma()
