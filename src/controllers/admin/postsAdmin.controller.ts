import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../../lib/errors.js'
import { prisma } from '../../lib/prisma.js'
import { estimateReadingTimeMinutes } from '../../lib/slug.js'
import {
  serializePost,
  serializeRevision,
  serializeTag,
  serializeTopic,
} from '../../lib/serialize.js'
import {
  adminPostUpdateSchema,
  publishPostSchema,
  setPostTagsSchema,
  setPostTopicsSchema,
} from '../../validation/schemas.js'

const uuidParam = z.string().uuid()

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const listPosts: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const status =
    typeof req.query.status === 'string' &&
    ['draft', 'published', 'archived'].includes(req.query.status)
      ? req.query.status
      : undefined
  const authorId =
    typeof req.query.authorId === 'string' && z.string().uuid().safeParse(req.query.authorId).success
      ? req.query.authorId
      : undefined
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''

  const where = {
    deletedAt: null as Date | null,
    ...(status ? { status } : {}),
    ...(authorId ? { authorId } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q } },
            { slug: { contains: q } },
            { excerpt: { contains: q } },
          ],
        }
      : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      skip,
      take: limit,
      orderBy: { updatedAt: 'desc' },
    }),
  ])

  res.json({
    items: rows.map(serializePost),
    total,
    page,
    limit,
  })
}

export const getPost: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const post = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!post) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  res.json(serializePost(post))
}

export const patchPost: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const body = adminPostUpdateSchema.parse(req.body)
  const existing = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!existing) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  let slug = body.slug
  if (slug && slug !== existing.slug) {
    const clash = await prisma.post.findFirst({
      where: { authorId: existing.authorId, slug, deletedAt: null, id: { not: id } },
    })
    if (clash) {
      throw new AppError(409, 'Slug already used for another post', 'SLUG_TAKEN')
    }
  }
  const readingTimeMinutes =
    body.body != null ? estimateReadingTimeMinutes(body.body) : undefined
  const post = await prisma.post.update({
    where: { id },
    data: {
      ...(body.title != null ? { title: body.title } : {}),
      ...(slug != null ? { slug } : {}),
      ...(body.subtitle !== undefined ? { subtitle: body.subtitle } : {}),
      ...(body.excerpt != null ? { excerpt: body.excerpt } : {}),
      ...(body.body != null ? { body: body.body } : {}),
      ...(body.coverImageUrl !== undefined ? { coverImageUrl: body.coverImageUrl } : {}),
      ...(body.status != null ? { status: body.status } : {}),
      ...(readingTimeMinutes != null ? { readingTimeMinutes } : {}),
    },
  })
  res.json(serializePost(post))
}

export const publishPost: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const body = publishPostSchema.parse(req.body)
  const existing = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!existing) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const publishedAt = body.publishedAt ? new Date(body.publishedAt) : new Date()
  const post = await prisma.post.update({
    where: { id },
    data: {
      status: 'published',
      publishedAt,
      readingTimeMinutes: estimateReadingTimeMinutes(existing.body),
    },
  })
  res.json(serializePost(post))
}

export const unpublishPost: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const existing = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!existing) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const post = await prisma.post.update({
    where: { id },
    data: { status: 'draft', publishedAt: null },
  })
  res.json(serializePost(post))
}

export const deletePost: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const existing = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!existing) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  await prisma.post.update({
    where: { id },
    data: { deletedAt: new Date() },
  })
  res.status(204).send()
}

export const putPostTags: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const body = setPostTagsSchema.parse(req.body)
  const existing = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!existing) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const tags = await prisma.tag.findMany({ where: { id: { in: body.tagIds } } })
  if (tags.length !== body.tagIds.length) {
    throw new AppError(400, 'One or more tags do not exist', 'INVALID_TAGS')
  }
  await prisma.$transaction([
    prisma.postTag.deleteMany({ where: { postId: id } }),
    prisma.postTag.createMany({
      data: body.tagIds.map((tagId) => ({ postId: id, tagId })),
    }),
  ])
  res.status(204).send()
}

export const putPostTopics: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const body = setPostTopicsSchema.parse(req.body)
  const existing = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!existing) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const topics = await prisma.topic.findMany({ where: { id: { in: body.topicIds } } })
  if (topics.length !== body.topicIds.length) {
    throw new AppError(400, 'One or more topics do not exist', 'INVALID_TOPICS')
  }
  await prisma.$transaction([
    prisma.postTopic.deleteMany({ where: { postId: id } }),
    prisma.postTopic.createMany({
      data: body.topicIds.map((topicId) => ({ postId: id, topicId })),
    }),
  ])
  res.status(204).send()
}

export const getPostTags: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const post = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!post) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const rows = await prisma.postTag.findMany({
    where: { postId: id },
    include: { tag: true },
  })
  res.json(rows.map((r) => serializeTag(r.tag)))
}

export const getPostTopics: RequestHandler = async (req, res) => {
  const id = uuidParam.parse(req.params.id)
  const post = await prisma.post.findFirst({ where: { id, deletedAt: null } })
  if (!post) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const rows = await prisma.postTopic.findMany({
    where: { postId: id },
    include: { topic: true },
  })
  res.json(rows.map((r) => serializeTopic(r.topic)))
}

export const listPostRevisions: RequestHandler = async (req, res) => {
  const postId = uuidParam.parse(req.params.id)
  const post = await prisma.post.findFirst({ where: { id: postId, deletedAt: null } })
  if (!post) {
    throw new AppError(404, 'Post not found', 'NOT_FOUND')
  }
  const revs = await prisma.postRevision.findMany({
    where: { postId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })
  res.json(revs.map(serializeRevision))
}
