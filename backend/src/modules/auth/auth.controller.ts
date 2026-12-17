import type { Request, Response } from 'express';
import { config } from '@/core/config';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendNoContent, sendSuccess } from '@/core/http/api-response';
import { AuthService } from './auth.service';
import { AuthValidation } from './auth.validation';
import type { IRequestUser } from './auth.types';

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

const initiateGithub = catchAsync(async (_req: Request, res: Response) => {
  const { url, state } = AuthService.buildGithubAuthUrl();

  res.cookie('oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  res.redirect(url);
});

const handleGithubCallback = catchAsync(async (req: Request, res: Response) => {
  const parsed = AuthValidation.GithubCallbackZodSchema.safeParse(req.query);
  if (!parsed.success) {
    throw badRequest('Invalid OAuth callback query', parsed.error.issues);
  }

  const { code, state } = parsed.data;
  const savedState = req.cookies?.oauth_state as string | undefined;

  if (!savedState || savedState !== state) {
    throw badRequest('Invalid OAuth state');
  }

  res.clearCookie('oauth_state', { path: '/' });

  const { token } = await AuthService.loginWithGithub(code);

  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE,
    path: '/',
  });

  res.redirect(config.FRONTEND_URL);
});

const logout = catchAsync(async (_req: Request, res: Response) => {
  res.clearCookie('token', { path: '/' });
  sendNoContent(res);
});

const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = req.user as unknown as IRequestUser;
  if (!user) throw unauthorized();

  const result = await AuthService.getMe(user.userId);
  sendSuccess(res, result);
});

export const AuthController = {
  initiateGithub,
  handleGithubCallback,
  logout,
  getMe,
};
