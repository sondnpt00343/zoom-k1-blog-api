import type { RequestHandler } from 'express'
import { z } from 'zod'
import { prisma } from '../../lib/prisma.js'
import { serializeReadEvent } from '../../lib/serialize.js'

/** UTC calendar dates YYYY-MM-DD for the last `n` days (inclusive of today UTC). */
function lastNDaysUtc(n: number): string[] {
  const out: string[] = []
  const now = new Date()
  const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  for (let i = n - 1; i >= 0; i--) {
    const ms = utcMidnight - i * 86_400_000
    out.push(new Date(ms).toISOString().slice(0, 10))
  }
  return out
}

function ymdFromSqlDay(day: Date | string): string {
  if (day instanceof Date) {
    return day.toISOString().slice(0, 10)
  }
  const s = String(day)
  return s.length >= 10 ? s.slice(0, 10) : s
}

function parsePageQuery(req: Parameters<RequestHandler>[0]) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  return { page, limit, skip: (page - 1) * limit }
}

export const getSummary: RequestHandler = async (_req, res) => {
  const since = new Date()
  since.setDate(since.getDate() - 7)

  const [
    usersTotal,
    postsTotal,
    commentsTotal,
    readEventsLast7d,
    postsPublished,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.comment.count({ where: { deletedAt: null } }),
    prisma.postReadEvent.count({ where: { createdAt: { gte: since } } }),
    prisma.post.count({ where: { deletedAt: null, status: 'published' } }),
  ])

  res.json({
    usersTotal,
    postsTotal,
    postsPublished,
    commentsTotal,
    readEventsLast7Days: readEventsLast7d,
  })
}

/** Time-series and breakdowns for admin dashboard charts. Buckets use UTC dates. */
export const getDashboard: RequestHandler = async (_req, res) => {
  const since30 = new Date()
  since30.setUTCDate(since30.getUTCDate() - 29)
  since30.setUTCHours(0, 0, 0, 0)

  const since7 = new Date()
  since7.setUTCDate(since7.getUTCDate() - 6)
  since7.setUTCHours(0, 0, 0, 0)

  const [
    usersTotal,
    postsTotal,
    commentsTotal,
    readEventsLast7d,
    postsPublished,
    rawDayBuckets,
    statusGroups,
    topPosts,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.comment.count({ where: { deletedAt: null } }),
    prisma.postReadEvent.count({ where: { createdAt: { gte: since7 } } }),
    prisma.post.count({ where: { deletedAt: null, status: 'published' } }),
    prisma.$queryRaw<Array<{ day: Date; cnt: bigint }>>`
      SELECT DATE(created_at) AS day, COUNT(*) AS cnt
      FROM post_read_events
      WHERE created_at >= ${since30}
      GROUP BY DATE(created_at)
      ORDER BY day ASC
    `,
    prisma.post.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.post.findMany({
      where: { deletedAt: null },
      orderBy: { viewCount: 'desc' },
      take: 10,
      select: {
        id: true,
        title: true,
        slug: true,
        viewCount: true,
        authorId: true,
      },
    }),
  ])

  const countByDay = new Map<string, number>()
  for (const row of rawDayBuckets) {
    countByDay.set(ymdFromSqlDay(row.day), Number(row.cnt))
  }

  const days30 = lastNDaysUtc(30)
  const readEventsByDay = days30.map((date) => ({
    date,
    count: countByDay.get(date) ?? 0,
  }))

  const sparklineReadEvents = readEventsByDay.slice(-14)

  const postsByStatus = statusGroups.map((g) => ({
    status: g.status,
    count: g._count._all,
  }))

  res.json({
    summary: {
      usersTotal,
      postsTotal,
      postsPublished,
      commentsTotal,
      readEventsLast7Days: readEventsLast7d,
    },
    readEventsByDay,
    sparklineReadEvents,
    postsByStatus,
    topPosts,
  })
}

export const listReadEvents: RequestHandler = async (req, res) => {
  const { page, limit, skip } = parsePageQuery(req)
  const postId =
    typeof req.query.postId === 'string' && z.string().uuid().safeParse(req.query.postId).success
      ? req.query.postId
      : undefined
  const from =
    typeof req.query.from === 'string' && !Number.isNaN(Date.parse(req.query.from))
      ? new Date(req.query.from)
      : undefined
  const to =
    typeof req.query.to === 'string' && !Number.isNaN(Date.parse(req.query.to))
      ? new Date(req.query.to)
      : undefined

  const where = {
    ...(postId ? { postId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.postReadEvent.count({ where }),
    prisma.postReadEvent.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ])

  res.json({
    items: rows.map(serializeReadEvent),
    total,
    page,
    limit,
  })
}
