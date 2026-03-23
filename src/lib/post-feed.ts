import { prisma } from './prisma.js'
import { serializePost, serializeProfile } from './serialize.js'

export async function getPublishedPostsJson(
  topicSlug: string | undefined,
  tagSlug: string | undefined,
  authorUsername: string | undefined,
  includeAuthor: boolean,
) {
  const where = {
    status: 'published' as const,
    deletedAt: null,
    ...(topicSlug
      ? { topics: { some: { topic: { slug: topicSlug } } } }
      : {}),
    ...(tagSlug ? { tags: { some: { tag: { slug: tagSlug } } } } : {}),
    ...(authorUsername
      ? {
          author: {
            profile: {
              is: { username: authorUsername },
            },
          },
        }
      : {}),
  }
  const posts = await prisma.post.findMany({
    where,
    orderBy: { publishedAt: 'desc' },
  })
  if (!includeAuthor) return posts.map(serializePost)
  const authorIds = [...new Set(posts.map((p) => p.authorId))]
  const profiles = await prisma.userProfile.findMany({
    where: { userId: { in: authorIds } },
  })
  const profilesByUserId = Object.fromEntries(
    profiles.map((p) => [p.userId, serializeProfile(p)]),
  )
  return { posts: posts.map(serializePost), profilesByUserId }
}

export async function getSearchPostsJson(q: string, includeAuthor: boolean) {
  const posts = await prisma.post.findMany({
    where: {
      status: 'published',
      deletedAt: null,
      OR: [
        { title: { contains: q } },
        { excerpt: { contains: q } },
        { body: { contains: q } },
      ],
    },
    orderBy: { publishedAt: 'desc' },
    take: 50,
  })
  if (!includeAuthor) return posts.map(serializePost)
  const authorIds = [...new Set(posts.map((p) => p.authorId))]
  const profiles = await prisma.userProfile.findMany({
    where: { userId: { in: authorIds } },
  })
  const profilesByUserId = Object.fromEntries(
    profiles.map((p) => [p.userId, serializeProfile(p)]),
  )
  return { posts: posts.map(serializePost), profilesByUserId }
}
