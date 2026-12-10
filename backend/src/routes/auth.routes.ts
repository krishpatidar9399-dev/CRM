import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { loginSchema } from '../validators/auth.validator.js';

const router = Router();

router.post('/login', validateBody(loginSchema), authController.login);
router.post('/logout', requireAuth, authController.logout);
router.post('/stop-impersonation', authController.stopImpersonation);
router.get('/me', requireAuth, authController.getMe);

export default router;
