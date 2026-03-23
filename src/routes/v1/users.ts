import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { requireAuth } from '../../middleware/auth.js'

const router = Router()

router.use(requireAuth)

router.post(
  '/:userId/follow',
  asyncHandler(async (req, res) => {
    const followeeId = z.string().uuid().parse(req.params.userId)
    const followerId = req.userId!
    if (followerId === followeeId) {
      throw new AppError(400, 'Cannot follow yourself', 'SELF_FOLLOW')
    }
    const target = await prisma.user.findFirst({
      where: { id: followeeId, deletedAt: null, status: 'active' },
    })
    if (!target) {
      throw new AppError(404, 'User not found', 'NOT_FOUND')
    }
    try {
      await prisma.userFollow.create({
        data: { followerId, followeeId },
      })
    } catch {
      // already following
    }
    res.status(204).send()
  }),
)

router.delete(
  '/:userId/follow',
  asyncHandler(async (req, res) => {
    const followeeId = z.string().uuid().parse(req.params.userId)
    await prisma.userFollow.deleteMany({
      where: { followerId: req.userId!, followeeId },
    })
    res.status(204).send()
  }),
)

export default router
