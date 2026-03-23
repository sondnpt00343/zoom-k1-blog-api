import path from 'node:path'
import { randomUUID } from 'node:crypto'

import type { NextFunction, Request, Response } from 'express'
import { Router } from 'express'
import multer from 'multer'

import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializeMedia } from '../../lib/serialize.js'
import { getPublicBaseUrl, getUploadDir } from '../../lib/upload-config.js'
import { asyncHandler } from '../../lib/async-handler.js'
import { requireAuth } from '../../middleware/auth.js'

const uploadDir = getUploadDir()

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir)
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowed = ['.jpg', '.jpeg', '.png', '.webp']
    const suffix = allowed.includes(ext) ? ext : '.bin'
    cb(null, `${randomUUID()}${suffix}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
    if (ok) {
      cb(null, true)
      return
    }
    cb(
      new AppError(400, 'Only JPEG, PNG, and WebP images are allowed', 'INVALID_FILE_TYPE'),
    )
  },
})

const router = Router()

function handleUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (err) {
      next(err)
      return
    }
    next()
  })
}

router.post(
  '/',
  requireAuth,
  handleUpload,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'No image file (field name: file)', 'NO_FILE')
    }
    const base = getPublicBaseUrl()
    const url = `${base}/uploads/${req.file.filename}`
    const byteSize = BigInt(req.file.size)

    const asset = await prisma.mediaAsset.create({
      data: {
        ownerId: req.userId!,
        storageKey: req.file.filename,
        url,
        mimeType: req.file.mimetype,
        byteSize,
      },
    })

    res.status(201).json({
      url,
      asset: serializeMedia(asset),
    })
  }),
)

export default router
