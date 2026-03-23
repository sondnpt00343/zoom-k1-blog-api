import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { verifyAccessToken } from '../../lib/jwt.js'
import { prisma } from '../../lib/prisma.js'
import { serializeProfile } from '../../lib/serialize.js'

const router = Router()

router.get(
  '/user/:userId',
  asyncHandler(async (req, res) => {
    const userId = z.string().uuid().parse(req.params.userId)
    const profile = await prisma.userProfile.findUnique({
      where: { userId },
      include: { user: true },
    })
    if (!profile || profile.user.deletedAt != null || profile.user.status !== 'active') {
      throw new AppError(404, 'Profile not found', 'NOT_FOUND')
    }
    const followerCount = await prisma.userFollow.count({
      where: { followeeId: profile.userId },
    })
    res.json({ ...serializeProfile(profile), followerCount })
  }),
)

router.get(
  '/:username',
  asyncHandler(async (req, res) => {
    const username = String(req.params.username)
    const profile = await prisma.userProfile.findUnique({
      where: { username },
      include: { user: true },
    })
    if (!profile || profile.user.deletedAt != null || profile.user.status !== 'active') {
      throw new AppError(404, 'Profile not found', 'NOT_FOUND')
    }
    const followerCount = await prisma.userFollow.count({
      where: { followeeId: profile.userId },
    })
    let viewerFollows = false
    const auth = req.headers.authorization
    if (auth?.startsWith('Bearer ')) {
      try {
        const { sub } = verifyAccessToken(auth.slice(7))
        if (sub !== profile.userId) {
          const f = await prisma.userFollow.findUnique({
            where: {
              followerId_followeeId: { followerId: sub, followeeId: profile.userId },
            },
          })
          viewerFollows = !!f
        }
      } catch {
        /* invalid token — ignore */
      }
    }
    res.json({ ...serializeProfile(profile), followerCount, viewerFollows })
  }),
)

export default router
