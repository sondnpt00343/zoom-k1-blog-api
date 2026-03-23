import { Router } from 'express'
import { asyncHandler } from '../../lib/async-handler.js'
import * as topicController from '../../controllers/topic.controller.js'
import { requireAuth } from '../../middleware/auth.js'

const router = Router()

router.get('/', asyncHandler(topicController.listTopics))
router.get('/by-slug/:slug/posts', asyncHandler(topicController.listPostsByTopicSlug))
router.get('/by-slug/:slug', asyncHandler(topicController.getTopicBySlug))
router.post(
  '/:topicId/follow',
  requireAuth,
  asyncHandler(topicController.followTopicHandler),
)
router.delete(
  '/:topicId/follow',
  requireAuth,
  asyncHandler(topicController.unfollowTopicHandler),
)

export default router
