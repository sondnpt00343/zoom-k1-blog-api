import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { serializeProfile, serializeUser } from '../../lib/serialize.js'
import { adminUpdateUserSchema, updateProfileSchema } from '../../validation/schemas.js'

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const listUsers: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const role =
    typeof req.query.role === 'string' && ['reader', 'writer', 'admin'].includes(req.query.role)
      ? req.query.role
      : undefined
  const status =
    typeof req.query.status === 'string' &&
    ['active', 'suspended', 'deleted'].includes(req.query.status)
      ? req.query.status
      : undefined
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''

  const where = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { email: { contains: q } },
            { profile: { displayName: { contains: q } } },
            { profile: { username: { contains: q } } },
          ],
        }
      : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: { profile: true },
    }),
  ])

  res.json({
    items: rows.map((u) => ({
      user: serializeUser(u),
      profile: u.profile ? serializeProfile(u.profile) : null,
    })),
    total,
    page,
    limit,
  })
}

export const getUser: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const u = await prisma.user.findFirst({
    where: { id },
    include: { profile: true },
  })
  if (!u) {
    throw new AppError(404, 'User not found', 'NOT_FOUND')
  }
  res.json({
    user: serializeUser(u),
    profile: u.profile ? serializeProfile(u.profile) : null,
  })
}

export const patchUser: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const body = adminUpdateUserSchema.parse(req.body)
  const existing = await prisma.user.findFirst({ where: { id } })
  if (!existing) {
    throw new AppError(404, 'User not found', 'NOT_FOUND')
  }
  const user = await prisma.user.update({
    where: { id },
    data: {
      ...(body.role != null ? { role: body.role } : {}),
      ...(body.status != null ? { status: body.status } : {}),
    },
  })
  const profile = await prisma.userProfile.findUnique({ where: { userId: id } })
  res.json({
    user: serializeUser(user),
    profile: profile ? serializeProfile(profile) : null,
  })
}

export const patchUserProfile: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const body = updateProfileSchema.parse(req.body)
  const prof = await prisma.userProfile.findUnique({ where: { userId: id } })
  if (!prof) {
    throw new AppError(404, 'Profile not found', 'NOT_FOUND')
  }
  if (body.username) {
    const taken = await prisma.userProfile.findFirst({
      where: { username: body.username, userId: { not: id } },
    })
    if (taken) {
      throw new AppError(409, 'Username already taken', 'USERNAME_TAKEN')
    }
  }
  const profile = await prisma.userProfile.update({
    where: { userId: id },
    data: {
      ...(body.displayName != null ? { displayName: body.displayName } : {}),
      ...(body.bio != null ? { bio: body.bio } : {}),
      ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl ?? '' } : {}),
      ...(body.username != null ? { username: body.username } : {}),
    },
  })
  res.json(serializeProfile(profile))
}
