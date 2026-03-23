import type {
  User,
  UserProfile,
  Post,
  Tag,
  Topic,
  Comment,
  MediaAsset,
  PostRevision,
  PostReadEvent,
} from '../generated/prisma/client.js'

export function toIso(d: Date | null | undefined): string | null {
  if (d == null) return null
  return d.toISOString()
}

export function serializeUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    emailVerifiedAt: toIso(u.emailVerifiedAt),
    role: u.role,
    status: u.status,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
    deletedAt: toIso(u.deletedAt),
  }
}

export function serializeProfile(p: UserProfile) {
  return {
    userId: p.userId,
    displayName: p.displayName,
    username: p.username,
    bio: p.bio,
    avatarUrl: p.avatarUrl,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }
}

export function serializePost(p: Post) {
  return {
    id: p.id,
    authorId: p.authorId,
    title: p.title,
    slug: p.slug,
    subtitle: p.subtitle,
    excerpt: p.excerpt,
    body: p.body,
    coverImageUrl: p.coverImageUrl,
    status: p.status,
    publishedAt: toIso(p.publishedAt),
    readingTimeMinutes: p.readingTimeMinutes,
    clapCount: p.clapCount,
    commentCount: p.commentCount,
    viewCount: p.viewCount,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    deletedAt: toIso(p.deletedAt),
  }
}

export function serializeTag(t: Tag) {
  return { id: t.id, name: t.name, slug: t.slug }
}

export function serializeTopic(t: Topic) {
  return { id: t.id, name: t.name, slug: t.slug, description: t.description }
}

export function serializeComment(c: Comment) {
  return {
    id: c.id,
    postId: c.postId,
    userId: c.userId,
    parentId: c.parentId,
    body: c.body,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    deletedAt: toIso(c.deletedAt),
  }
}

export function serializeMedia(m: MediaAsset) {
  return {
    id: m.id,
    ownerId: m.ownerId,
    storageKey: m.storageKey,
    url: m.url,
    mimeType: m.mimeType,
    byteSize: m.byteSize.toString(),
    createdAt: m.createdAt.toISOString(),
  }
}

export function serializeRevision(r: PostRevision) {
  const snap = r.snapshot as { title: string; body: string; subtitle: string | null }
  return {
    id: r.id,
    postId: r.postId,
    snapshot: snap,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
  }
}

export function readRatioToNumber(v: { toNumber(): number } | null | undefined): number | null {
  if (v == null) return null
  return v.toNumber()
}

export function serializeReadEvent(e: PostReadEvent) {
  return {
    id: e.id,
    postId: e.postId,
    userId: e.userId,
    sessionId: e.sessionId,
    readRatio: readRatioToNumber(e.readRatio),
    createdAt: e.createdAt.toISOString(),
  }
}
