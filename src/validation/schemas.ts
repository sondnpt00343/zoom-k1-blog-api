import { z } from 'zod'

/** Empty, absolute http(s) URL, or same-origin upload path returned by POST /uploads */
export const avatarUrlFieldSchema = z
  .string()
  .max(2048)
  .refine((s) => {
    if (s === '') return true
    if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(s)) return true
    try {
      const u = new URL(s)
      return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
      return false
    }
  }, 'Invalid avatar URL')

export const registerSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(100),
  username: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-zA-Z0-9_]+$/),
})

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  bio: z.string().max(10_000).optional(),
  avatarUrl: avatarUrlFieldSchema.optional(),
  username: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-zA-Z0-9_]+$/)
    .optional(),
})

export const createPostSchema = z.object({
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(200).optional(),
  subtitle: z.string().max(500).nullable().optional(),
  excerpt: z.string().max(500).optional(),
  body: z.string().min(1),
  coverImageUrl: z.string().max(2048).url().nullable().optional(),
})

export const updatePostSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  slug: z.string().min(1).max(200).optional(),
  subtitle: z.string().max(500).nullable().optional(),
  excerpt: z.string().max(500).optional(),
  body: z.string().min(1).optional(),
  coverImageUrl: z.string().max(2048).url().nullable().optional(),
  status: z.enum(['draft', 'archived']).optional(),
})

export const publishPostSchema = z.object({
  publishedAt: z.string().datetime().optional(),
})

export const setPostTagsSchema = z.object({
  tagIds: z.array(z.string().uuid()).max(50),
})

export const setPostTopicsSchema = z.object({
  topicIds: z.array(z.string().uuid()).max(20),
})

export const createCommentSchema = z.object({
  body: z.string().min(1).max(20_000),
  parentId: z.string().uuid().nullable().optional(),
})

export const updateCommentSchema = z.object({
  body: z.string().min(1).max(20_000),
})

export const clapSchema = z.object({
  count: z.number().int().min(1).max(50),
})

export const readEventSchema = z.object({
  sessionId: z.string().min(1).max(64),
  readRatio: z.number().min(0).max(1).optional(),
})

export const createMediaSchema = z.object({
  storageKey: z.string().min(1).max(512),
  url: z.string().min(1).max(2048),
  mimeType: z.string().min(1).max(128),
  byteSize: z.union([z.string().regex(/^\d+$/), z.number().int().nonnegative()]),
})

export const createRevisionSchema = z.object({
  snapshot: z.object({
    title: z.string().min(1).max(500),
    body: z.string().min(1),
    subtitle: z.string().max(500).nullable().optional(),
  }),
})

export const createTagSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).optional(),
})

export const createTopicSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).optional(),
  description: z.string().max(5000).optional(),
})

export const adminUpdateUserSchema = z.object({
  role: z.enum(['reader', 'writer', 'admin']).optional(),
  status: z.enum(['active', 'suspended', 'deleted']).optional(),
})

export const adminUpdateTagSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z.string().min(1).max(100).optional(),
})

export const adminUpdateTopicSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z.string().min(1).max(100).optional(),
  description: z.string().max(5000).optional(),
})

export const adminPostUpdateSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  slug: z.string().min(1).max(200).optional(),
  subtitle: z.string().max(500).nullable().optional(),
  excerpt: z.string().max(500).optional(),
  body: z.string().min(1).optional(),
  coverImageUrl: z.string().max(2048).url().nullable().optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
})
