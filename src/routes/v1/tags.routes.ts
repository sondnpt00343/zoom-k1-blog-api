import { Router } from 'express'
import { asyncHandler } from '../../lib/async-handler.js'
import * as tagController from '../../controllers/tag.controller.js'

const router = Router()

router.get('/', asyncHandler(tagController.listTags))
router.get('/by-slug/:slug/posts', asyncHandler(tagController.listPostsByTagSlug))
router.get('/:id', asyncHandler(tagController.getTagById))

export default router
