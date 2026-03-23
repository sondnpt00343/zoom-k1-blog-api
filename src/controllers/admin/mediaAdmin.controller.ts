import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializeMedia } from '../../lib/serialize.js'

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const listMedia: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const ownerId =
    typeof req.query.ownerId === 'string' && z.string().uuid().safeParse(req.query.ownerId).success
      ? req.query.ownerId
      : undefined

  const where = {
    ...(ownerId ? { ownerId } : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.mediaAsset.count({ where }),
    prisma.mediaAsset.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ])

  res.json({
    items: rows.map(serializeMedia),
    total,
    page,
    limit,
  })
}

export const getMedia: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const asset = await prisma.mediaAsset.findUnique({ where: { id } })
  if (!asset) {
    throw new AppError(404, 'Media not found', 'NOT_FOUND')
  }
  res.json(serializeMedia(asset))
}

export const deleteMedia: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const asset = await prisma.mediaAsset.findUnique({ where: { id } })
  if (!asset) {
    throw new AppError(404, 'Media not found', 'NOT_FOUND')
  }
  await prisma.mediaAsset.delete({ where: { id } })
  res.status(204).send()
}
