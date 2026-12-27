import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const publicPaths = ['/login', '/welcome', '/favicon.ico', '/icon.svg', '/apple-icon.png'];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    publicPaths.includes(pathname) ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/')
  ) {
    return NextResponse.next();
  }

  const apiUrl = new URL('/api/v1/me', process.env.API_URL ?? 'http://localhost:4000');
  const response = await fetch(apiUrl, {
    headers: { cookie: request.headers.get('cookie') ?? '' },
    cache: 'no-store',
  });

  if (response.status === 401) {
    // A visitor gets the public home page at "/". Every other page needs a sign-in.
    if (pathname === '/') {
      const home = request.nextUrl.clone();
      home.pathname = '/welcome';
      return NextResponse.rewrite(home);
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (!response.ok) {
    return new Response(`Could not verify the session (API returned ${response.status}).`, {
      status: 503,
    });
  }

  return NextResponse.next();
}
