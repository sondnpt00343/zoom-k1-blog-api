import type { RequestHandler } from 'express'
import { AppError } from '../lib/errors.js'
import { verifyAccessToken } from '../lib/jwt.js'

export const requireAuth: RequestHandler = (req, _res, next) => {
  const h = req.headers.authorization
  if (!h?.startsWith('Bearer ')) {
    next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'))
    return
  }
  try {
    const { sub } = verifyAccessToken(h.slice(7))
    req.userId = sub
    next()
  } catch {
    next(new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN'))
  }
}
