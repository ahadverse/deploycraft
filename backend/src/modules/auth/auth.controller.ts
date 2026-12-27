import type { Request, Response } from 'express';
import { config } from '@/core/config';
import { jwtUtils } from '@/core/jwt';
import { AppError, badRequest, unauthorized } from '@/core/errors/app-error';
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

// Connecting an account sends the user back here afterwards. Nothing else, so it is no open redirect.
const CONNECT_RETURN = new Set(['/projects/new', '/settings']);

const frontend = (path: string, params?: Record<string, string>) =>
  `${config.FRONTEND_URL}${path}${params ? `?${new URLSearchParams(params).toString()}` : ''}`;

/** Our own errors are safe to show; anything else is logged and replaced by the fallback. */
const errorMessage = (req: Request, error: unknown, fallback: string) => {
  if (error instanceof AppError) return error.message;
  req.log.error({ err: error }, fallback);
  return fallback;
};

/** The user's own (not read-only) session, if the request has one. */
async function ownSession(req: Request) {
  const token = req.cookies?.token as string | undefined;
  if (!token) return null;
  try {
    const session = await jwtUtils.verify(token);
    return session.impersonatorId === undefined ? session : null;
  } catch {
    return null;
  }
}

type Provider = 'GitHub' | 'Google';
const CONNECT_COOKIE = { GitHub: 'oauth_connect', Google: 'google_oauth_connect' } as const;

const askToSignIn = (res: Response, provider: Provider) =>
  res.redirect(
    frontend('/login', { error: `Sign in with your own account to connect ${provider}` }),
  );

/**
 * ?connect=1 links the account to the signed-in user instead of signing in with it. False when
 * there is nobody to link it to: the visitor is on the way to the login page.
 */
async function prepareConnect(req: Request, res: Response, provider: Provider): Promise<boolean> {
  const cookie = CONNECT_COOKIE[provider];
  if (req.query.connect !== '1') {
    // A connect that was started and left: this is a plain sign-in.
    if (req.cookies?.[cookie]) res.clearCookie(cookie, { path: '/' });
    return true;
  }
  if (!(await ownSession(req))) {
    askToSignIn(res, provider);
    return false;
  }
  const next = req.query.next;
  const back = typeof next === 'string' && CONNECT_RETURN.has(next) ? next : '/settings';
  res.cookie(cookie, back, oauthStateCookie);
  return true;
}

/** Finishes a connect that was started. False when this is a plain sign-in. */
async function finishConnect(
  req: Request,
  res: Response,
  provider: Provider,
  link: (userId: number) => Promise<void>,
): Promise<boolean> {
  const cookie = CONNECT_COOKIE[provider];
  const connectTo = req.cookies?.[cookie] as string | undefined;
  if (connectTo === undefined) return false;
  res.clearCookie(cookie, { path: '/' });
  const session = await ownSession(req);
  if (!session) {
    askToSignIn(res, provider);
    return true;
  }
  const key = provider.toLowerCase();
  try {
    await link(session.userId);
    const back = CONNECT_RETURN.has(connectTo) ? connectTo : '/settings';
    res.redirect(frontend(back, { [key]: 'connected' }));
  } catch (error) {
    const message = errorMessage(req, error, `Could not connect ${provider}`);
    res.redirect(frontend('/settings', { [`${key}_error`]: message }));
  }
  return true;
}

const initiateGithub = catchAsync(async (req: Request, res: Response) => {
  if (!(await prepareConnect(req, res, 'GitHub'))) return;
  const { url, state } = AuthService.buildGithubAuthUrl();
  res.cookie('oauth_state', state, oauthStateCookie);
  res.redirect(url);
});

const initiateGoogle = catchAsync(async (req: Request, res: Response) => {
  if (!(await prepareConnect(req, res, 'Google'))) return;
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

  if (await finishConnect(req, res, 'GitHub', (id) => AuthService.connectGithub(id, code))) return;

  try {
    const { token } = await AuthService.loginWithGithub(code);
    res.cookie('token', token, sessionCookie);
    res.redirect(config.FRONTEND_URL);
  } catch (error) {
    res.redirect(frontend('/login', { error: errorMessage(req, error, 'GitHub sign-in failed') }));
  }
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
  const link = (id: number) => AuthService.connectGoogle(id, code, savedNonce);
  if (await finishConnect(req, res, 'Google', link)) return;

  try {
    const { token } = await AuthService.loginWithGoogle(code, savedNonce);
    res.cookie('token', token, sessionCookie);
    res.redirect(config.FRONTEND_URL);
  } catch (error) {
    res.redirect(frontend('/login', { error: errorMessage(req, error, 'Google sign-in failed') }));
  }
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
