import type { Request, Response } from 'express';
import { config } from '@/core/config';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendNoContent, sendSuccess } from '@/core/http/api-response';
import { AuthService, IMPERSONATION_SESSION_MS } from './auth.service';
import { AuthValidation } from './auth.validation';
import type { IRequestUser } from './auth.types';

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

const oauthStateCookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: config.NODE_ENV === 'production',
  maxAge: 10 * 60 * 1000,
  path: '/',
};

const sessionCookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: config.NODE_ENV === 'production',
  maxAge: COOKIE_MAX_AGE,
  path: '/',
};

const initiateGithub = catchAsync(async (_req: Request, res: Response) => {
  const { url, state } = AuthService.buildGithubAuthUrl();
  res.cookie('oauth_state', state, oauthStateCookie);
  res.redirect(url);
});

const initiateGoogle = catchAsync(async (_req: Request, res: Response) => {
  const { url, state, nonce } = AuthService.buildGoogleAuthUrl();
  res.cookie('google_oauth_state', state, oauthStateCookie);
  res.cookie('google_oauth_nonce', nonce, oauthStateCookie);
  res.redirect(url);
});

const handleGithubCallback = catchAsync(async (req: Request, res: Response) => {
  const parsed = AuthValidation.OAuthCallbackZodSchema.safeParse(req.query);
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

  res.cookie('token', token, sessionCookie);
  res.redirect(config.FRONTEND_URL);
});

const handleGoogleCallback = catchAsync(async (req: Request, res: Response) => {
  const parsed = AuthValidation.OAuthCallbackZodSchema.safeParse(req.query);
  if (!parsed.success) {
    throw badRequest('Invalid Google OAuth callback query', parsed.error.issues);
  }

  const { code, state } = parsed.data;
  const savedState = req.cookies?.google_oauth_state as string | undefined;
  const savedNonce = req.cookies?.google_oauth_nonce as string | undefined;
  if (!savedState || savedState !== state || !savedNonce) {
    throw badRequest('Invalid Google OAuth state');
  }

  res.clearCookie('google_oauth_state', { path: '/' });
  res.clearCookie('google_oauth_nonce', { path: '/' });
  const { token } = await AuthService.loginWithGoogle(code, savedNonce);
  res.cookie('token', token, sessionCookie);
  res.redirect(config.FRONTEND_URL);
});

// "Log in as user": the admin panel opens this with a one-minute ticket.
const impersonate = catchAsync(async (req: Request, res: Response) => {
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  try {
    const token = await AuthService.startImpersonation(ticket);
    res.cookie('token', token, { ...sessionCookie, maxAge: IMPERSONATION_SESSION_MS });
    res.redirect(`${config.FRONTEND_URL}/`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not open the account';
    res.redirect(`${config.FRONTEND_URL}/login?error=${encodeURIComponent(message)}`);
  }
});

const logout = catchAsync(async (_req: Request, res: Response) => {
  res.clearCookie('token', { path: '/' });
  sendNoContent(res);
});

const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = req.user as unknown as IRequestUser;
  if (!user) throw unauthorized();

  const result = await AuthService.getMe(user.userId, user.impersonatorId);
  sendSuccess(res, result);
});

export const AuthController = {
  initiateGithub,
  handleGithubCallback,
  initiateGoogle,
  handleGoogleCallback,
  impersonate,
  logout,
  getMe,
};
