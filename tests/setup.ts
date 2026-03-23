import { beforeEach } from 'vitest'
import { prisma } from '../src/lib/prisma.js'

beforeEach(async () => {
  await prisma.comment.deleteMany({ where: { parentId: { not: null } } })
  await prisma.$transaction([
    prisma.postReadEvent.deleteMany(),
    prisma.postRevision.deleteMany(),
    prisma.mediaAsset.deleteMany(),
    prisma.bookmark.deleteMany(),
    prisma.postClap.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.postTag.deleteMany(),
    prisma.postTopic.deleteMany(),
    prisma.post.deleteMany(),
    prisma.topicFollow.deleteMany(),
    prisma.userFollow.deleteMany(),
    prisma.tag.deleteMany(),
    prisma.topic.deleteMany(),
    prisma.userProfile.deleteMany(),
    prisma.user.deleteMany(),
  ])
})
