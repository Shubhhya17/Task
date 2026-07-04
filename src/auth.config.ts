import type { NextAuthConfig } from 'next-auth';

export const authConfig = {
  pages: {
    signIn: '/login',
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isAuthRoute = nextUrl.pathname.startsWith('/login') || nextUrl.pathname.startsWith('/signup');
      const isProtectedRoute = nextUrl.pathname.startsWith('/documents');

      if (isAuthRoute) {
        if (isLoggedIn) {
          return Response.redirect(new URL('/documents', nextUrl));
        }
        return true;
      }

      if (isProtectedRoute && !isLoggedIn) {
        return false; // Redirects to sign-in page
      }

      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
  providers: [], // configured in auth.ts to avoid Edge runtime issues with Prisma
} satisfies NextAuthConfig;
