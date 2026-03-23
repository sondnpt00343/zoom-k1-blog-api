import type { Topic } from '../generated/prisma/client.js'
import { AppError } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { getPublishedPostsJson } from '../lib/post-feed.js'
import { slugify } from '../lib/slug.js'

export async function listTopicsOrdered(): Promise<Topic[]> {
  return prisma.topic.findMany({ orderBy: { name: 'asc' } })
}

export async function createTopicRecord(input: {
  name: string
  slug?: string | undefined
  description?: string | undefined
}): Promise<Topic> {
  const slug = input.slug?.trim() ? input.slug.trim() : slugify(input.name)
  return prisma.topic.create({
    data: {
      name: input.name,
      slug,
      description: input.description ?? '',
    },
  })
}

export async function findTopicBySlug(slug: string): Promise<Topic | null> {
  return prisma.topic.findUnique({ where: { slug } })
}

export async function findTopicById(id: string): Promise<Topic | null> {
  return prisma.topic.findUnique({ where: { id } })
}

export async function getPublishedPostsByTopicSlug(
  slug: string,
  includeAuthor: boolean,
) {
  return getPublishedPostsJson(slug, undefined, undefined, includeAuthor)
}

export async function getTopicDetailForViewer(
  slug: string,
  viewerUserId: string | null,
): Promise<{ topic: Topic; viewerFollows: boolean } | null> {
  const topic = await findTopicBySlug(slug)
  if (!topic) return null
  let viewerFollows = false
  if (viewerUserId) {
    const f = await prisma.topicFollow.findUnique({
      where: { userId_topicId: { userId: viewerUserId, topicId: topic.id } },
    })
    viewerFollows = !!f
  }
  return { topic, viewerFollows }
}

export async function followTopic(topicId: string, userId: string): Promise<void> {
  const topic = await findTopicById(topicId)
  if (!topic) {
    throw new AppError(404, 'Topic not found', 'NOT_FOUND')
  }
  try {
    await prisma.topicFollow.create({
      data: { userId, topicId },
    })
  } catch {
    // already following
  }
}

export async function unfollowTopic(topicId: string, userId: string): Promise<void> {
  await prisma.topicFollow.deleteMany({
    where: { userId, topicId },
  })
}

export async function updateTopicRecord(
  id: string,
  data: { name?: string; slug?: string; description?: string },
): Promise<Topic> {
  return prisma.topic.update({
    where: { id },
    data: {
      ...(data.name != null ? { name: data.name } : {}),
      ...(data.slug != null ? { slug: data.slug } : {}),
      ...(data.description != null ? { description: data.description } : {}),
    },
  })
}

export async function countPostsUsingTopic(topicId: string): Promise<number> {
  return prisma.postTopic.count({ where: { topicId } })
}

export async function deleteTopicById(id: string): Promise<void> {
  await prisma.topic.delete({ where: { id } })
}
