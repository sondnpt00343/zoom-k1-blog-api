import type { RequestHandler } from 'express'
import { AppError } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'

export function requireRole(...allowed: string[]): RequestHandler {
  return async (req, _res, next) => {
    const uid = req.userId
    if (!uid) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'))
      return
    }
    const user = await prisma.user.findFirst({
      where: { id: uid, deletedAt: null },
    })
    if (!user) {
      next(new AppError(401, 'User not found', 'UNAUTHORIZED'))
      return
    }
    if (!allowed.includes(user.role)) {
      next(new AppError(403, 'Insufficient permissions', 'FORBIDDEN'))
      return
    }
    next()
  }
}

export const requireAdmin = requireRole('admin')
