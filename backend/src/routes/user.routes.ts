import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { requireAuth, requireUser } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateLeadStatusSchema } from '../validators/user.validator.js';

const router = Router();

// All user routes require an authenticated User session with an assigned Main Group
router.use(requireAuth, requireUser);

router.get('/dashboard', userController.getUserDashboard);
router.get('/product-groups', userController.listUserProductGroups);
router.post('/product-groups/:id/fetch', userController.fetchLeadBatch);
router.get('/leads', userController.listUserLeads);
router.patch('/leads/:assignmentId/read', userController.markLeadAsRead);
router.patch(
  '/leads/:assignmentId/status',
  validateBody(updateLeadStatusSchema),
  userController.updateAssignedLeadStatus
);
router.get('/batches/current', userController.getCurrentBatch);

export default router;
