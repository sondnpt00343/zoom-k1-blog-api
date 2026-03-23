import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/async-handler.js'
import { AppError } from '../../lib/errors.js'
import { verifyAccessToken } from '../../lib/jwt.js'
import { getPublishedPostsJson, getSearchPostsJson } from '../../lib/post-feed.js'
import { prisma } from '../../lib/prisma.js'
import {
  serializeComment,
  serializePost,
  serializeRevision,
  serializeTag,
  serializeTopic,
} from '../../lib/serialize.js'
import { estimateReadingTimeMinutes, slugify } from '../../lib/slug.js'
import { requireAuth } from '../../middleware/auth.js'
import {
  clapSchema,
  createCommentSchema,
  createRevisionSchema,
  publishPostSchema,
  readEventSchema,
  setPostTagsSchema,
  setPostTopicsSchema,
  createPostSchema,
  updatePostSchema,
} from '../../validation/schemas.js'

const router = Router()

const uuidParam = z.string().uuid()

router.get(
  '/published',
  asyncHandler(async (req, res) => {
    const topicSlug =
      typeof req.query.topicSlug === 'string' ? req.query.topicSlug.trim() : undefined
    const tagSlug =
      typeof req.query.tagSlug === 'string' ? req.query.tagSlug.trim() : undefined
    const authorUsername =
      typeof req.query.authorUsername === 'string'
        ? req.query.authorUsername.trim()
        : undefined
    const includeAuthor = req.query.include === 'author'
    const payload = await getPublishedPostsJson(
      topicSlug,
      tagSlug,
      authorUsername,
      includeAuthor,
    )
    res.json(payload)
  }),
)

router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
    if (!q) {
      res.json([])
      return
    }
    const includeAuthor = req.query.include === 'author'
    const payload = await getSearchPostsJson(q, includeAuthor)
    res.json(payload)
  }),
)

router.get(
  '/by-slug/:username/:slug',
  asyncHandler(async (req, res) => {
    const username = String(req.params.username)
    const slug = String(req.params.slug)
    const post = await prisma.post.findFirst({
      where: {
        slug,
        deletedAt: null,
        author: {
          deletedAt: null,
          profile: { username },
        },
      },
    })
    if (!post) {
      res.status(404).json({ error: { message: 'Post not found', code: 'NOT_FOUND' } })
      return
    }
    if (post.status === 'published') {
      res.json(serializePost(post))
      return
    }
    const auth = req.headers.authorization
    if (!auth?.startsWith('Bearer ')) {
      res.status(404).json({ error: { message: 'Post not found', code: 'NOT_FOUND' } })
      return
    }
    try {
      const { sub } = verifyAccessToken(auth.slice(7))
      if (sub !== post.authorId) {
        res.status(404).json({ error: { message: 'Post not found', code: 'NOT_FOUND' } })
        return
      }
    } catch {
      res.status(404).json({ error: { message: 'Post not found', code: 'NOT_FOUND' } })
      return
    }
    res.json(serializePost(post))
  }),
)

router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = createPostSchema.parse(req.body)
    let slug = body.slug?.trim() ? body.slug.trim() : slugify(body.title)
    const authorId = req.userId!
    for (let i = 0; i < 20; i++) {
      const exists = await prisma.post.findFirst({
        where: { authorId, slug, deletedAt: null },
      })
      if (!exists) break
      slug = `${slugify(body.title)}-${i + 1}`
    }
    const rt = estimateReadingTimeMinutes(body.body)
    const post = await prisma.post.create({
      data: {
        authorId,
        title: body.title,
        slug,
        subtitle: body.subtitle ?? null,
        excerpt: body.excerpt?.slice(0, 500) ?? '',
        body: body.body,
        coverImageUrl: body.coverImageUrl ?? null,
        status: 'draft',
        readingTimeMinutes: rt,
      },
    })
    res.status(201).json(serializePost(post))
  }),
)

router.patch(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const body = updatePostSchema.parse(req.body)
    const existing = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (existing.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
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
  }),
)

router.post(
  '/:id/publish',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const body = publishPostSchema.parse(req.body)
    const existing = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (existing.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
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
  }),
)

router.post(
  '/:id/unpublish',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const existing = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (existing.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
    }
    const post = await prisma.post.update({
      where: { id },
      data: { status: 'draft', publishedAt: null },
    })
    res.json(serializePost(post))
  }),
)

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const existing = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (existing.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
    }
    await prisma.post.update({
      where: { id },
      data: { deletedAt: new Date() },
    })
    res.status(204).send()
  }),
)

router.put(
  '/:id/tags',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const body = setPostTagsSchema.parse(req.body)
    const existing = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (existing.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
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
  }),
)

router.put(
  '/:id/topics',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const body = setPostTopicsSchema.parse(req.body)
    const existing = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!existing) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (existing.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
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
  }),
)

router.get(
  '/:id/tags',
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const post = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (post.status !== 'published') {
      const auth = req.headers.authorization
      if (!auth?.startsWith('Bearer ')) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED')
      }
      try {
        const { sub } = verifyAccessToken(auth.slice(7))
        if (sub !== post.authorId) {
          throw new AppError(403, 'Forbidden', 'FORBIDDEN')
        }
      } catch (e) {
        if (e instanceof AppError) throw e
        throw new AppError(401, 'Invalid token', 'INVALID_TOKEN')
      }
    }
    const rows = await prisma.postTag.findMany({
      where: { postId: id },
      include: { tag: true },
    })
    res.json(rows.map((r) => serializeTag(r.tag)))
  }),
)

router.get(
  '/:id/topics',
  asyncHandler(async (req, res) => {
    const id = uuidParam.parse(req.params.id)
    const post = await prisma.post.findFirst({
      where: { id, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (post.status !== 'published') {
      const auth = req.headers.authorization
      if (!auth?.startsWith('Bearer ')) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED')
      }
      try {
        const { sub } = verifyAccessToken(auth.slice(7))
        if (sub !== post.authorId) {
          throw new AppError(403, 'Forbidden', 'FORBIDDEN')
        }
      } catch (e) {
        if (e instanceof AppError) throw e
        throw new AppError(401, 'Invalid token', 'INVALID_TOKEN')
      }
    }
    const rows = await prisma.postTopic.findMany({
      where: { postId: id },
      include: { topic: true },
    })
    res.json(rows.map((r) => serializeTopic(r.topic)))
  }),
)

router.get(
  '/:postId/comments',
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    const comments = await prisma.comment.findMany({
      where: { postId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    })
    res.json(comments.map(serializeComment))
  }),
)

router.post(
  '/:postId/comments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const body = createCommentSchema.parse(req.body)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (post.status !== 'published') {
      throw new AppError(403, 'Comments only on published posts', 'NOT_PUBLISHED')
    }
    if (body.parentId) {
      const parent = await prisma.comment.findFirst({
        where: { id: body.parentId, postId, deletedAt: null },
      })
      if (!parent) {
        throw new AppError(400, 'Invalid parent comment', 'INVALID_PARENT')
      }
    }
    const comment = await prisma.$transaction(async (tx) => {
      const c = await tx.comment.create({
        data: {
          postId,
          userId: req.userId!,
          parentId: body.parentId ?? null,
          body: body.body,
        },
      })
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
      })
      return c
    })
    res.status(201).json(serializeComment(comment))
  }),
)

router.put(
  '/:postId/claps',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const body = clapSchema.parse(req.body)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null, status: 'published' },
    })
    if (!post) {
      throw new AppError(404, 'Post not found or not published', 'NOT_FOUND')
    }
    await prisma.$transaction(async (tx) => {
      await tx.postClap.upsert({
        where: { postId_userId: { postId, userId: req.userId! } },
        create: { postId, userId: req.userId!, count: body.count },
        update: { count: body.count },
      })
      const sum = await tx.postClap.aggregate({
        where: { postId },
        _sum: { count: true },
      })
      await tx.post.update({
        where: { id: postId },
        data: { clapCount: sum._sum.count ?? 0 },
      })
    })
    const row = await prisma.postClap.findUnique({
      where: { postId_userId: { postId, userId: req.userId! } },
    })
    res.json({
      postId,
      userId: req.userId,
      count: row?.count ?? body.count,
      updatedAt: row?.updatedAt.toISOString() ?? new Date().toISOString(),
    })
  }),
)

router.get(
  '/:postId/claps/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const row = await prisma.postClap.findUnique({
      where: { postId_userId: { postId, userId: req.userId! } },
    })
    if (!row) {
      res.json(null)
      return
    }
    res.json({
      postId,
      userId: req.userId,
      count: row.count,
      updatedAt: row.updatedAt.toISOString(),
    })
  }),
)

router.post(
  '/:postId/bookmark',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    try {
      await prisma.bookmark.create({
        data: { userId: req.userId!, postId },
      })
    } catch {
      // already bookmarked — idempotent
    }
    res.status(204).send()
  }),
)

router.delete(
  '/:postId/bookmark',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    await prisma.bookmark.deleteMany({
      where: { userId: req.userId!, postId },
    })
    res.status(204).send()
  }),
)

router.post(
  '/:postId/read-events',
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const body = readEventSchema.parse(req.body)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null, status: 'published' },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    let userId: string | null = null
    const auth = req.headers.authorization
    if (auth?.startsWith('Bearer ')) {
      try {
        userId = verifyAccessToken(auth.slice(7)).sub
      } catch {
        userId = null
      }
    }
    const event = await prisma.$transaction(async (tx) => {
      const e = await tx.postReadEvent.create({
        data: {
          postId,
          userId,
          sessionId: body.sessionId,
          readRatio: body.readRatio ?? null,
        },
      })
      await tx.post.update({
        where: { id: postId },
        data: { viewCount: { increment: 1 } },
      })
      return e
    })
    res.status(201).json({
      id: event.id,
      postId: event.postId,
      userId: event.userId,
      sessionId: event.sessionId,
      readRatio: event.readRatio?.toNumber() ?? null,
      createdAt: event.createdAt.toISOString(),
    })
  }),
)

router.get(
  '/:postId/revisions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (post.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
    }
    const revs = await prisma.postRevision.findMany({
      where: { postId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    res.json(revs.map(serializeRevision))
  }),
)

router.post(
  '/:postId/revisions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const postId = uuidParam.parse(req.params.postId)
    const body = createRevisionSchema.parse(req.body)
    const post = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    })
    if (!post) {
      throw new AppError(404, 'Post not found', 'NOT_FOUND')
    }
    if (post.authorId !== req.userId) {
      throw new AppError(403, 'Forbidden', 'FORBIDDEN')
    }
    const rev = await prisma.postRevision.create({
      data: {
        postId,
        createdBy: req.userId!,
        snapshot: body.snapshot,
      },
    })
    res.status(201).json(serializeRevision(rev))
  }),
)

export default router
