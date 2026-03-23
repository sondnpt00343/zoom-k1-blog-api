import { Router } from 'express'
import { asyncHandler } from '../../lib/async-handler.js'
import * as tagsAdminController from '../../controllers/admin/tagsAdmin.controller.js'
import { requireAuth } from '../../middleware/auth.js'
import { requireAdmin } from '../../middleware/require-role.js'

/** Legacy POST `/tags` for blog-ui; canonical admin CRUD lives under `/admin/tags`. */
export const tagPostRouter = Router()
tagPostRouter.post(
  '/',
  requireAuth,
  requireAdmin,
  asyncHandler(tagsAdminController.createTag),
)
