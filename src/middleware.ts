import { NextRequest, NextResponse } from 'next/server';

const TOKEN_COOKIE = 'pharmadcr_token';
const ROLE_COOKIE = 'pharmadcr_role';

// Routes strictly accessible only to ADMIN accounts (logs route kept intact for future re-enable)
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

    // Redirect removed Call Plan / Tour Plan routes cleanly to Dashboard
    if (
      pathname === '/dashboard/call-plans' ||
      pathname.startsWith('/dashboard/call-plans/') ||
      pathname === '/dashboard/tour-plans' ||
      pathname.startsWith('/dashboard/tour-plans/') ||
      pathname === '/dashboard/mpo-progress' ||
      pathname.startsWith('/dashboard/mpo-progress/')
    ) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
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
