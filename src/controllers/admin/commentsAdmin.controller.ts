import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializeComment } from '../../lib/serialize.js'
import { updateCommentSchema } from '../../validation/schemas.js'

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const listComments: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const postId =
    typeof req.query.postId === 'string' && z.string().uuid().safeParse(req.query.postId).success
      ? req.query.postId
      : undefined
  const userId =
    typeof req.query.userId === 'string' && z.string().uuid().safeParse(req.query.userId).success
      ? req.query.userId
      : undefined
  const includeDeleted = req.query.includeDeleted === '1' || req.query.includeDeleted === 'true'

  const where = {
    ...(postId ? { postId } : {}),
    ...(userId ? { userId } : {}),
    ...(includeDeleted ? {} : { deletedAt: null }),
  }

  const [total, rows] = await Promise.all([
    prisma.comment.count({ where }),
    prisma.comment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ])

  res.json({
    items: rows.map(serializeComment),
    total,
    page,
    limit,
  })
}

export const patchComment: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const body = updateCommentSchema.parse(req.body)
  const existing = await prisma.comment.findFirst({
    where: { id },
  })
  if (!existing) {
    throw new AppError(404, 'Comment not found', 'NOT_FOUND')
  }
  const comment = await prisma.comment.update({
    where: { id },
    data: { body: body.body },
  })
  res.json(serializeComment(comment))
}

export const deleteComment: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const existing = await prisma.comment.findFirst({
    where: { id, deletedAt: null },
  })
  if (!existing) {
    throw new AppError(404, 'Comment not found', 'NOT_FOUND')
  }
  await prisma.$transaction(async (tx) => {
    await tx.comment.update({
      where: { id },
      data: { deletedAt: new Date() },
    })
    await tx.post.update({
      where: { id: existing.postId },
      data: { commentCount: { decrement: 1 } },
    })
  })
  res.status(204).send()
}
