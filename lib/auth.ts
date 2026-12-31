import { db } from '@/db/drizzle';
import {
  account,
  oauthAccessToken,
  oauthApplication,
  oauthConsent,
  session,
  user,
  verification,
} from '@/db/schema';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { mcp } from 'better-auth/plugins';
import { after } from 'next/server';
import { CONSENT_PAGE, isAwaitingConsent, parseReturnUrl } from '@/lib/oauth-consent';

function mcpResourceUrl(): string | undefined {
  const raw = process.env.BETTER_AUTH_URL?.trim();
  if (!raw) return undefined;
  try {
    return `${new URL(raw).origin}/api/mcp`;
  } catch {
    return undefined;
  }
}

// Better Auth 1.4.10's mcp() plugin attaches an after-hook that attempts to
// re-run authorizeMCPOAuth on sign-in with an empty ctx.query. Instead, our
// /login page detects OAuth authorize params and forwards back to
// /api/auth/mcp/authorize via callbackURL for both email and Google sign-in.
const rawMcpPlugin = mcp({
  loginPage: '/login',
  resource: mcpResourceUrl(),
  // The types only take it here; the plugin reads its options as one object.
  oidcConfig: { loginPage: '/login', consentPage: CONSENT_PAGE },
});
const mcpPlugin = {
  ...rawMcpPlugin,
  hooks: { after: [] },
};

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user,
      session,
      account,
      verification,
      oauthApplication,
      oauthAccessToken,
      oauthConsent,
    },
  }),
  plugins: [mcpPlugin],
  // Better Auth's own rate limiter (on in production) identifies clients by
  // IP. Use the same header as lib/rate-limit.ts: on Vercel `x-real-ip` is
  // set by the platform. Without this it read x-forwarded-for, so every E2E
  // user in a production build shared one sign-up limit (3 per 10 s).
  advanced: {
    ipAddress: { ipAddressHeaders: ['x-real-ip', 'x-forwarded-for'] },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // I11: a profile photo is only ever set by our upload action, which
      // checks the image and who uploaded it. Better Auth's own update-user
      // endpoint can't set one (it would take any URL, including someone
      // else's photo).
      if (ctx.path === '/update-user' && ctx.body && typeof ctx.body === 'object' && 'image' in ctx.body) {
        throw new APIError('BAD_REQUEST', { message: 'Change your photo from your account page.' });
      }

      // Connecting an app over MCP always asks first. Better Auth only asks
      // when the app itself requests it, so the app could skip the question.
      if (ctx.path === '/mcp/authorize') {
        return { context: { query: { prompt: 'consent' } } };
      }
      // The page answers through features/mcp/actions.ts. Better Auth's own
      // endpoint doesn't check who is answering.
      if (ctx.path === '/oauth2/consent') {
        throw new APIError('NOT_FOUND');
      }
      // Better Auth would exchange a code nobody has allowed yet: that code is
      // in the consent page's address.
      if (ctx.path === '/mcp/token') {
        const code: unknown = ctx.body instanceof FormData ? ctx.body.get('code') : ctx.body?.code;
        if (code) {
          // The endpoint turns whatever it gets into a string, so do the same.
          const stored = await ctx.context.internalAdapter.findVerificationValue(String(code));
          if (stored && isAwaitingConsent(stored.value)) {
            throw new APIError('BAD_REQUEST', {
              error: 'invalid_grant',
              error_description: 'The user has not allowed this app yet',
            });
          }
        }
      }
      if (ctx.path === '/mcp/register') {
        const uris: unknown = ctx.body?.redirect_uris;
        // Stored as one comma-separated text, so a comma would make two.
        if (Array.isArray(uris) && uris.some((uri) => typeof uri !== 'string' || uri.includes(',') || !parseReturnUrl(uri))) {
          throw new APIError('BAD_REQUEST', {
            error: 'invalid_redirect_uri',
            error_description: 'This redirect URI is not allowed',
          });
        }
      }
    }),
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },
  emailAndPassword: {
    enabled: true,
    // P3.1: password reset. Links expire after an hour and work once;
    // resetting signs the user out on every device.
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      // Send after the response: awaiting the email here would make
      // "account exists" responses measurably slower than "no account",
      // leaking which addresses are registered.
      // Imported lazily so the mailer stays out of the proxy bundle.
      after(async () => {
        const { sendPasswordResetEmail } = await import('@/lib/email');
        await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl: url });
      });
    },
  },
  // P3.2: email verification, as a soft gate. Unverified users can use the
  // app but can't accept invites from /invites or get email notifications
  // (see the banner in the workspace layout). Google accounts arrive
  // verified.
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      // Always land on our confirmation page (it also explains bad or
      // expired links), whatever callback the sign-up form passed.
      const verifyUrl = new URL(url);
      verifyUrl.searchParams.set('callbackURL', '/email-verified');
      after(async () => {
        const { sendVerificationEmail } = await import('@/lib/email');
        await sendVerificationEmail({ to: user.email, name: user.name, verifyUrl: verifyUrl.toString() });
      });
    },
  },
});
