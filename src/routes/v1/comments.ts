import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializeComment } from '../../lib/serialize.js'
import { requireAuth } from '../../middleware/auth.js'
import { updateCommentSchema } from '../../validation/schemas.js'

const router = Router()

router.use(requireAuth)

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id)
    const body = updateCommentSchema.parse(req.body)
    const existing = await prisma.comment.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Comment not found', 'NOT_FOUND')
    }
    if (existing.userId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
    }
    const comment = await prisma.comment.update({
      where: { id },
      data: { body: body.body },
    })
    res.json(serializeComment(comment))
  }),
)

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id)
    const existing = await prisma.comment.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Comment not found', 'NOT_FOUND')
    }
    if (existing.userId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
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
  }),
)

export default router
