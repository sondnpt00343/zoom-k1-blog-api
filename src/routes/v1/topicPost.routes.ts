import { Router } from 'express'
import { asyncHandler } from '../../lib/async-handler.js'
import * as topicsAdminController from '../../controllers/admin/topicsAdmin.controller.js'
import { requireAuth } from '../../middleware/auth.js'
import { requireAdmin } from '../../middleware/require-role.js'

/** Legacy POST `/topics` for blog-ui; canonical admin CRUD lives under `/admin/topics`. */
export const topicPostRouter = Router()
topicPostRouter.post(
  '/',
  requireAuth,
  requireAdmin,
  asyncHandler(topicsAdminController.createTopic),
)
