import { Router } from 'express'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { signAccessToken } from '../../lib/jwt.js'
import { hashPassword, verifyPassword } from '../../lib/password.js'
import { prisma } from '../../lib/prisma.js'
import { serializeUser, serializeProfile } from '../../lib/serialize.js'
import { requireAuth } from '../../middleware/auth.js'
import { loginSchema, registerSchema } from '../../validation/schemas.js'

const router = Router()

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body)
    const passwordHash = await hashPassword(body.password)
    const existing = await prisma.user.findFirst({
      where: { email: body.email, deletedAt: null },
    })
    if (existing) {
      throw new AppError(409, 'Email already registered', 'EMAIL_TAKEN')
    }
    const unameTaken = await prisma.userProfile.findUnique({
      where: { username: body.username },
    })
    if (unameTaken) {
      throw new AppError(409, 'Username already taken', 'USERNAME_TAKEN')
    }
    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        role: 'writer',
        status: 'active',
        profile: {
          create: {
            displayName: body.displayName,
            username: body.username,
            bio: '',
            avatarUrl: '',
          },
        },
      },
      include: { profile: true },
    })
    const token = signAccessToken(user.id)
    res.status(201).json({
      token,
      user: serializeUser(user),
      profile: user.profile ? serializeProfile(user.profile) : null,
    })
  }),
)

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body)
    const user = await prisma.user.findFirst({
      where: { email: body.email, deletedAt: null },
      include: { profile: true },
    })
    if (!user?.passwordHash) {
      throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS')
    }
    if (user.status !== 'active') {
      throw new AppError(403, 'Account is not active', 'ACCOUNT_INACTIVE')
    }
    const ok = await verifyPassword(body.password, user.passwordHash)
    if (!ok) {
      throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS')
    }
    const token = signAccessToken(user.id)
    res.json({
      token,
      user: serializeUser(user),
      profile: user.profile ? serializeProfile(user.profile) : null,
    })
  }),
)

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findFirst({
      where: { id: req.userId!, deletedAt: null },
      include: { profile: true },
    })
    if (!user) {
      throw new AppError(404, 'User not found', 'NOT_FOUND')
    }
    res.json({
      user: serializeUser(user),
      profile: user.profile ? serializeProfile(user.profile) : null,
    })
  }),
)

export default router
