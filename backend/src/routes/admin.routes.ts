import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { leadFileUpload } from '../middleware/upload.middleware.js';
import {
  createProductGroupSchema,
  createUserSchema,
  deleteLeadsByFilterSchema,
  importLeadsMetaSchema,
  resetUserPasswordSchema,
  updateLimitsSchema,
  updateProductGroupSchema,
  updateUserSchema,
} from '../validators/admin.validator.js';

const router = Router();

// All admin routes require an authenticated Admin session
router.use(requireAuth, requireAdmin);

router.get('/dashboard', adminController.getAdminDashboard);
router.get('/reports/mis', adminController.getMisReport);

router.get('/users', adminController.listUsers);
router.post('/users', validateBody(createUserSchema), adminController.createUser);
router.patch('/users/:id', validateBody(updateUserSchema), adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);
router.post('/users/:id/reset-password', validateBody(resetUserPasswordSchema), adminController.resetUserPassword);
router.post('/users/:id/open-as', adminController.openAsUser);

router.get('/product-groups', adminController.listProductGroups);
router.post('/product-groups', validateBody(createProductGroupSchema), adminController.createProductGroup);
router.delete('/product-groups/:id', adminController.deleteProductGroup);
router.patch('/product-groups/:id', validateBody(updateProductGroupSchema), adminController.updateProductGroup);
router.patch('/product-groups/:id/limits', validateBody(updateLimitsSchema), adminController.updateProductGroupLimits);

router.get('/leads', adminController.listLeads);
router.post(
  '/leads/import/preview',
  leadFileUpload.single('file'),
  validateBody(importLeadsMetaSchema),
  adminController.previewLeadImport
);
router.post(
  '/leads/import/confirm',
  leadFileUpload.single('file'),
  validateBody(importLeadsMetaSchema),
  adminController.confirmLeadImport
);
router.delete('/leads', validateBody(deleteLeadsByFilterSchema), adminController.deleteLeadsByFilter);
router.delete('/leads/:id', adminController.softDeleteLead);

export default router;
