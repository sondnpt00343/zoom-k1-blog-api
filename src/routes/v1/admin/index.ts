import { Router } from 'express'
import { asyncHandler } from '../../../lib/async-handler.js'
import * as analyticsAdmin from '../../../controllers/admin/analyticsAdmin.controller.js'
import * as commentsAdmin from '../../../controllers/admin/commentsAdmin.controller.js'
import * as mediaAdmin from '../../../controllers/admin/mediaAdmin.controller.js'
import * as postsAdmin from '../../../controllers/admin/postsAdmin.controller.js'
import * as tagsAdmin from '../../../controllers/admin/tagsAdmin.controller.js'
import * as topicsAdmin from '../../../controllers/admin/topicsAdmin.controller.js'
import * as usersAdmin from '../../../controllers/admin/usersAdmin.controller.js'
import { requireAuth } from '../../../middleware/auth.js'
import { requireAdmin } from '../../../middleware/require-role.js'

const router = Router()

router.use(requireAuth, requireAdmin)

router.get('/users', asyncHandler(usersAdmin.listUsers))
router.get('/users/:id', asyncHandler(usersAdmin.getUser))
router.patch('/users/:id', asyncHandler(usersAdmin.patchUser))
router.patch('/users/:id/profile', asyncHandler(usersAdmin.patchUserProfile))

router.get('/posts', asyncHandler(postsAdmin.listPosts))
router.get('/posts/:id/revisions', asyncHandler(postsAdmin.listPostRevisions))
router.get('/posts/:id', asyncHandler(postsAdmin.getPost))
router.patch('/posts/:id', asyncHandler(postsAdmin.patchPost))
router.post('/posts/:id/publish', asyncHandler(postsAdmin.publishPost))
router.post('/posts/:id/unpublish', asyncHandler(postsAdmin.unpublishPost))
router.delete('/posts/:id', asyncHandler(postsAdmin.deletePost))
router.put('/posts/:id/tags', asyncHandler(postsAdmin.putPostTags))
router.put('/posts/:id/topics', asyncHandler(postsAdmin.putPostTopics))
router.get('/posts/:id/tags', asyncHandler(postsAdmin.getPostTags))
router.get('/posts/:id/topics', asyncHandler(postsAdmin.getPostTopics))

router.get('/tags', asyncHandler(tagsAdmin.listTags))
router.post('/tags', asyncHandler(tagsAdmin.createTag))
router.get('/tags/:id', asyncHandler(tagsAdmin.getTag))
router.patch('/tags/:id', asyncHandler(tagsAdmin.patchTag))
router.delete('/tags/:id', asyncHandler(tagsAdmin.deleteTag))

router.get('/topics', asyncHandler(topicsAdmin.listTopics))
router.post('/topics', asyncHandler(topicsAdmin.createTopic))
router.get('/topics/:id', asyncHandler(topicsAdmin.getTopic))
router.patch('/topics/:id', asyncHandler(topicsAdmin.patchTopic))
router.delete('/topics/:id', asyncHandler(topicsAdmin.deleteTopic))

router.get('/comments', asyncHandler(commentsAdmin.listComments))
router.patch('/comments/:id', asyncHandler(commentsAdmin.patchComment))
router.delete('/comments/:id', asyncHandler(commentsAdmin.deleteComment))

router.get('/media', asyncHandler(mediaAdmin.listMedia))
router.get('/media/:id', asyncHandler(mediaAdmin.getMedia))
router.delete('/media/:id', asyncHandler(mediaAdmin.deleteMedia))

router.get('/analytics/summary', asyncHandler(analyticsAdmin.getSummary))
router.get('/analytics/dashboard', asyncHandler(analyticsAdmin.getDashboard))
router.get('/analytics/read-events', asyncHandler(analyticsAdmin.listReadEvents))

export default router
