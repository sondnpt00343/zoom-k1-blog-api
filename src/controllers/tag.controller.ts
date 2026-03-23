import type { RequestHandler } from 'express'
import { z } from 'zod'
import { serializeTag } from '../lib/serialize.js'
import {
  findTagById,
  findTagBySlug,
  getPublishedPostsByTagSlug,
  listTagsOrdered,
} from '../services/tag.service.js'

export const listTags: RequestHandler = async (_req, res) => {
  const tags = await listTagsOrdered()
  res.json(tags.map(serializeTag))
}

export const listPostsByTagSlug: RequestHandler = async (req, res) => {
  const slug = String(req.params.slug)
  const includeAuthor = req.query.include === 'author'
  const tag = await findTagBySlug(slug)
  if (!tag) {
    res.json(includeAuthor ? { posts: [], profilesByUserId: {} } : [])
    return
  }
  const payload = await getPublishedPostsByTagSlug(slug, includeAuthor)
  res.json(payload)
}

export const getTagById: RequestHandler = async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const tag = await findTagById(id)
  if (!tag) {
    res.status(404).json({ error: { message: 'Tag not found', code: 'NOT_FOUND' } })
    return
  }
  res.json(serializeTag(tag))
}
