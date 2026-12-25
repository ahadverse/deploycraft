import { Router } from 'express';
import { AuthController } from './auth.controller';
import { checkAuth } from './auth.middleware';

const router = Router();

router.get('/auth/github', AuthController.initiateGithub);
router.get('/auth/github/callback', AuthController.handleGithubCallback);
router.get('/auth/google', AuthController.initiateGoogle);
router.get('/auth/google/callback', AuthController.handleGoogleCallback);
// Opened from the admin panel with a one-minute ticket; sets a read-only session.
router.get('/auth/impersonate', AuthController.impersonate);
router.post('/auth/logout', checkAuth(), AuthController.logout);
router.get('/me', checkAuth(), AuthController.getMe);

export const AuthRoutes = router;
