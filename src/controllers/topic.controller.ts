import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../lib/errors.js'
import { verifyAccessToken } from '../lib/jwt.js'
import { serializeTopic } from '../lib/serialize.js'
import {
  findTopicBySlug,
  followTopic,
  getPublishedPostsByTopicSlug,
  getTopicDetailForViewer,
  listTopicsOrdered,
  unfollowTopic,
} from '../services/topic.service.js'

export const listTopics: RequestHandler = async (_req, res) => {
  const topics = await listTopicsOrdered()
  res.json(topics.map(serializeTopic))
}

export const listPostsByTopicSlug: RequestHandler = async (req, res) => {
  const slug = String(req.params.slug)
  const includeAuthor = req.query.include === 'author'
  const topic = await findTopicBySlug(slug)
  if (!topic) {
    res.json(includeAuthor ? { posts: [], profilesByUserId: {} } : [])
    return
  }
  const payload = await getPublishedPostsByTopicSlug(slug, includeAuthor)
  res.json(payload)
}

export const getTopicBySlug: RequestHandler = async (req, res) => {
  const slug = String(req.params.slug)
  let viewerUserId: string | null = null
  const auth = req.headers.authorization
  if (auth?.startsWith('Bearer ')) {
    try {
      viewerUserId = verifyAccessToken(auth.slice(7)).sub
    } catch {
      viewerUserId = null
    }
  }
  const detail = await getTopicDetailForViewer(slug, viewerUserId)
  if (!detail) {
    throw new AppError(404, 'Topic not found', 'NOT_FOUND')
  }
  res.json({
    ...serializeTopic(detail.topic),
    viewerFollows: detail.viewerFollows,
  })
}

export const followTopicHandler: RequestHandler = async (req, res) => {
  const topicId = z.string().uuid().parse(req.params.topicId)
  await followTopic(topicId, req.userId!)
  res.status(204).send()
}

export const unfollowTopicHandler: RequestHandler = async (req, res) => {
  const topicId = z.string().uuid().parse(req.params.topicId)
  await unfollowTopic(topicId, req.userId!)
  res.status(204).send()
}
