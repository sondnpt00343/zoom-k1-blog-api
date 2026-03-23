import type { Tag } from '../generated/prisma/client.js'
import { prisma } from '../lib/prisma.js'
import { getPublishedPostsJson } from '../lib/post-feed.js'
import { slugify } from '../lib/slug.js'

export async function listTagsOrdered(): Promise<Tag[]> {
  return prisma.tag.findMany({ orderBy: { name: 'asc' } })
}

export async function createTagRecord(input: {
  name: string
  slug?: string | undefined
}): Promise<Tag> {
  const slug = input.slug?.trim() ? input.slug.trim() : slugify(input.name)
  return prisma.tag.create({
    data: { name: input.name, slug },
  })
}

export async function findTagBySlug(slug: string): Promise<Tag | null> {
  return prisma.tag.findUnique({ where: { slug } })
}

export async function findTagById(id: string): Promise<Tag | null> {
  return prisma.tag.findUnique({ where: { id } })
}

export async function getPublishedPostsByTagSlug(
  slug: string,
  includeAuthor: boolean,
) {
  return getPublishedPostsJson(undefined, slug, undefined, includeAuthor)
}

export async function updateTagRecord(
  id: string,
  data: { name?: string; slug?: string },
): Promise<Tag> {
  return prisma.tag.update({
    where: { id },
    data: {
      ...(data.name != null ? { name: data.name } : {}),
      ...(data.slug != null ? { slug: data.slug } : {}),
    },
  })
}

export async function countPostsUsingTag(tagId: string): Promise<number> {
  return prisma.postTag.count({ where: { tagId } })
}

export async function deleteTagById(id: string): Promise<void> {
  await prisma.tag.delete({ where: { id } })
}
