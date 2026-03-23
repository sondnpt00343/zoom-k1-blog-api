import { Router } from 'express'
import authRouter from './auth.js'
import adminRouter from './admin/index.js'
import commentsRouter from './comments.js'
import mediaRouter from './media.js'
import meRouter from './me.js'
import postsRouter from './posts.js'
import profilesRouter from './profiles.js'
import { tagPostRouter } from './tagPost.routes.js'
import tagsGetRouter from './tags.routes.js'
import { topicPostRouter } from './topicPost.routes.js'
import topicsUserRouter from './topics.routes.js'
import uploadsRouter from './uploads.js'
import usersRouter from './users.js'

const router = Router()

router.use('/auth', authRouter)
router.use('/me', meRouter)
router.use('/profiles', profilesRouter)
router.use('/posts', postsRouter)

router.use('/admin', adminRouter)

router.use('/tags', tagsGetRouter)
router.use('/tags', tagPostRouter)

router.use('/topics', topicsUserRouter)
router.use('/topics', topicPostRouter)

router.use('/comments', commentsRouter)
router.use('/users', usersRouter)
router.use('/media', mediaRouter)
router.use('/uploads', uploadsRouter)

export default router
