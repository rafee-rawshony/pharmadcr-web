import { NextRequest, NextResponse } from 'next/server';

const TOKEN_COOKIE = 'pharmadcr_token';
const ROLE_COOKIE = 'pharmadcr_role';

// Routes strictly accessible only to ADMIN accounts
const ADMIN_ONLY_PREFIXES = [
  '/dashboard/territories',
  '/dashboard/users',
  '/dashboard/inventory',
  '/dashboard/logs',
];

function isValidWebRole(role: string | undefined): boolean {
  return role === 'ADMIN' || role === 'MANAGER';
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  const role = request.cookies.get(ROLE_COOKIE)?.value;
  const isAuthenticated = Boolean(token && isValidWebRole(role));

  if (pathname === '/') {
    const target = isAuthenticated ? '/dashboard' : '/login';
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (pathname === '/login') {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/dashboard')) {
    if (!isAuthenticated) {
      return NextResponse.redirect(new URL('/login', request.url));
    }

    // Redirect legacy tour-plans URL to call-plans
    if (
      pathname === '/dashboard/tour-plans' ||
      pathname.startsWith('/dashboard/tour-plans/')
    ) {
      return NextResponse.redirect(new URL('/dashboard/call-plans', request.url));
    }

    const isAdminRoute = ADMIN_ONLY_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

    if (isAdminRoute && role !== 'ADMIN') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/login', '/dashboard/:path*'],
};
