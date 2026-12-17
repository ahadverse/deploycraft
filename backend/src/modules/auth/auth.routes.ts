import { Router } from 'express';
import { AuthController } from './auth.controller';
import { checkAuth } from './auth.middleware';

const router = Router();

router.get('/auth/github', AuthController.initiateGithub);
router.get('/auth/github/callback', AuthController.handleGithubCallback);
router.post('/auth/logout', checkAuth(), AuthController.logout);
router.get('/me', checkAuth(), AuthController.getMe);

export const AuthRoutes = router;
