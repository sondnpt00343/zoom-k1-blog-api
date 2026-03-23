import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { slugify } from '../../lib/slug.js'
import { serializeTopic } from '../../lib/serialize.js'
import {
  countPostsUsingTopic,
  createTopicRecord,
  deleteTopicById,
  updateTopicRecord,
} from '../../services/topic.service.js'
import { adminUpdateTopicSchema, createTopicSchema } from '../../validation/schemas.js'

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const listTopics: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  const where = q
    ? {
        OR: [
          { name: { contains: q } },
          { slug: { contains: q } },
          { description: { contains: q } },
        ],
      }
    : {}

  const [total, rows] = await Promise.all([
    prisma.topic.count({ where }),
    prisma.topic.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
    }),
  ])

  res.json({
    items: rows.map(serializeTopic),
    total,
    page,
    limit,
  })
}

export const createTopic: RequestHandler = async (req, res) => {
  const body = createTopicSchema.parse(req.body)
  const topic = await createTopicRecord({
    name: body.name,
    slug: body.slug,
    description: body.description,
  })
  res.status(201).json(serializeTopic(topic))
}

export const getTopic: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const topic = await prisma.topic.findUnique({ where: { id } })
  if (!topic) {
    throw new AppError(404, 'Topic not found', 'NOT_FOUND')
  }
  res.json(serializeTopic(topic))
}

export const patchTopic: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const body = adminUpdateTopicSchema.parse(req.body)
  const existing = await prisma.topic.findUnique({ where: { id } })
  if (!existing) {
    throw new AppError(404, 'Topic not found', 'NOT_FOUND')
  }
  let slug = body.slug
  if (body.name != null && body.slug == null) {
    slug = slugify(body.name)
  }
  try {
    const topic = await updateTopicRecord(id, {
      ...(body.name != null ? { name: body.name } : {}),
      ...(slug != null ? { slug } : {}),
      ...(body.description != null ? { description: body.description } : {}),
    })
    res.json(serializeTopic(topic))
  } catch {
    throw new AppError(409, 'Name or slug conflict', 'CONFLICT')
  }
}

export const deleteTopic: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const existing = await prisma.topic.findUnique({ where: { id } })
  if (!existing) {
    throw new AppError(404, 'Topic not found', 'NOT_FOUND')
  }
  const n = await countPostsUsingTopic(id)
  if (n > 0) {
    throw new AppError(
      409,
      'Topic is still assigned to posts; remove from posts first',
      'TOPIC_IN_USE',
    )
  }
  await deleteTopicById(id)
  res.status(204).send()
}
