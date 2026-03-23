import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { slugify } from '../../lib/slug.js'
import { serializeTag } from '../../lib/serialize.js'
import {
  countPostsUsingTag,
  createTagRecord,
  deleteTagById,
  updateTagRecord,
} from '../../services/tag.service.js'
import { adminUpdateTagSchema, createTagSchema } from '../../validation/schemas.js'

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const listTags: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  const where = q
    ? {
        OR: [{ name: { contains: q } }, { slug: { contains: q } }],
      }
    : {}

  const [total, rows] = await Promise.all([
    prisma.tag.count({ where }),
    prisma.tag.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
    }),
  ])

  res.json({
    items: rows.map(serializeTag),
    total,
    page,
    limit,
  })
}

export const createTag: RequestHandler = async (req, res) => {
  const body = createTagSchema.parse(req.body)
  const tag = await createTagRecord({
    name: body.name,
    slug: body.slug,
  })
  res.status(201).json(serializeTag(tag))
}

export const getTag: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const tag = await prisma.tag.findUnique({ where: { id } })
  if (!tag) {
    throw new AppError(404, 'Tag not found', 'NOT_FOUND')
  }
  res.json(serializeTag(tag))
}

export const patchTag: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const body = adminUpdateTagSchema.parse(req.body)
  const existing = await prisma.tag.findUnique({ where: { id } })
  if (!existing) {
    throw new AppError(404, 'Tag not found', 'NOT_FOUND')
  }
  let slug = body.slug
  if (body.name != null && body.slug == null) {
    slug = slugify(body.name)
  }
  try {
    const tag = await updateTagRecord(id, {
      ...(body.name != null ? { name: body.name } : {}),
      ...(slug != null ? { slug } : {}),
    })
    res.json(serializeTag(tag))
  } catch {
    throw new AppError(409, 'Name or slug conflict', 'CONFLICT')
  }
}

export const deleteTag: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const existing = await prisma.tag.findUnique({ where: { id } })
  if (!existing) {
    throw new AppError(404, 'Tag not found', 'NOT_FOUND')
  }
  const n = await countPostsUsingTag(id)
  if (n > 0) {
    throw new AppError(
      409,
      'Tag is still assigned to posts; remove from posts first',
      'TAG_IN_USE',
    )
  }
  await deleteTagById(id)
  res.status(204).send()
}
