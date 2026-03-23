import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializeMedia } from '../../lib/serialize.js'
import { requireAuth } from '../../middleware/auth.js'
import { createMediaSchema } from '../../validation/schemas.js'

const router = Router()

router.use(requireAuth)

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createMediaSchema.parse(req.body)
    const byteSize =
      typeof body.byteSize === 'string' ? BigInt(body.byteSize) : BigInt(body.byteSize)
    const asset = await prisma.mediaAsset.create({
      data: {
        ownerId: req.userId!,
        storageKey: body.storageKey,
        url: body.url,
        mimeType: body.mimeType,
        byteSize,
      },
    })
    res.status(201).json(serializeMedia(asset))
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id)
    const asset = await prisma.mediaAsset.findUnique({ where: { id } })
    if (!asset) {
      throw new AppError(404, 'Media not found', 'NOT_FOUND')
    }
    if (asset.ownerId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
    }
    res.json(serializeMedia(asset))
  }),
)

export default router
