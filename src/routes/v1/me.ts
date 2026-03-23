import { Router } from 'express'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializePost, serializeProfile } from '../../lib/serialize.js'
import { requireAuth } from '../../middleware/auth.js'
import { updateProfileSchema } from '../../validation/schemas.js'

const router = Router()

router.use(requireAuth)

router.patch(
  '/profile',
  asyncHandler(async (req, res) => {
    const body = updateProfileSchema.parse(req.body)
    const uid = req.userId!
    if (body.username) {
      const taken = await prisma.userProfile.findFirst({
        where: { username: body.username, userId: { not: uid } },
      })
      if (taken) {
        throw new AppError(409, 'Username already taken', 'USERNAME_TAKEN')
      }
    }
    const profile = await prisma.userProfile.update({
      where: { userId: uid },
      data: {
        ...(body.displayName != null ? { displayName: body.displayName } : {}),
        ...(body.bio != null ? { bio: body.bio } : {}),
        ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl ?? '' } : {}),
        ...(body.username != null ? { username: body.username } : {}),
      },
    })
    res.json(serializeProfile(profile))
  }),
)

router.get(
  '/posts',
  asyncHandler(async (req, res) => {
    const posts = await prisma.post.findMany({
      where: { authorId: req.userId!, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
    })
    res.json(posts.map(serializePost))
  }),
)

router.get(
  '/bookmarks',
  asyncHandler(async (req, res) => {
    const rows = await prisma.bookmark.findMany({
      where: { userId: req.userId! },
      include: { post: true },
      orderBy: { createdAt: 'desc' },
    })
    const posts = rows.map((b) => b.post).filter((p) => p.deletedAt == null)
    res.json(posts.map(serializePost))
  }),
)

export default router
