import type { ErrorRequestHandler, RequestHandler } from 'express'
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client'
import multer from 'multer'
import { ZodError } from 'zod'
import { AppError } from '../lib/errors.js'

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { message: 'Not found', code: 'NOT_FOUND' } })
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: err.flatten(),
      },
    })
    return
  }
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { message: err.message, code: err.code ?? 'APP_ERROR' },
    })
    return
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        error: { message: 'File too large (max 5MB)', code: 'FILE_TOO_LARGE' },
      })
      return
    }
    res.status(400).json({
      error: { message: err.message, code: 'UPLOAD_ERROR' },
    })
    return
  }
  if (err instanceof PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: { message: 'Unique constraint violation', code: 'CONFLICT' },
      })
      return
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: { message: 'Record not found', code: 'NOT_FOUND' },
      })
      return
    }
  }
  console.error(err)
  const isDev = process.env.NODE_ENV !== 'production'
  res.status(500).json({
    error: {
      message: 'Internal server error',
      code: 'INTERNAL',
      ...(isDev && err instanceof Error ? { stack: err.stack } : {}),
    },
  })
}
