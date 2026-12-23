import { safeCallbackPath } from '@/lib/safe-redirect';
import AuthPageContainer from '../components/auth-page-container';
import { AuthPageHeader } from '../components/auth-page-header';
import { SocialLoginDivider } from '../components/social-login-divider';
import { LoginForm } from './components/login-form';
import { SocialLoginButtons } from './components/social-login-buttons';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { callbackURL: raw, deleted, reset } = params;

  // When Better Auth's MCP OAuth authorize endpoint redirects an unauthenticated
  // user to /login?client_id=...&response_type=code..., carry the exact query
  // string back to /api/auth/mcp/authorize once they finish logging in.
  let mcpAuthorizePath: string | null = null;
  if (typeof params.client_id === 'string' && params.response_type === 'code') {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === 'string') qs.set(k, v);
      else if (Array.isArray(v) && v[0] !== undefined) qs.set(k, v[0]);
    }
    mcpAuthorizePath = `/api/auth/mcp/authorize?${qs.toString()}`;
  }

  const callbackURL = mcpAuthorizePath ?? safeCallbackPath(raw);
  const query = callbackURL === '/' ? '' : `?callbackURL=${encodeURIComponent(callbackURL)}`;

  return (
    <AuthPageContainer>
      <AuthPageHeader
        title='Welcome back!'
        subtitle="Don't have an account?"
        linkText='Register'
        linkHref={`/register${query}`}
      />
      {deleted === '1' && (
        <p role='status' className='rounded-md border bg-muted/50 px-3 py-2 text-sm'>
          Your account has been deleted.
        </p>
      )}
      {reset === '1' && (
        <p role='status' className='rounded-md border bg-muted/50 px-3 py-2 text-sm'>
          Your password has been changed. Log in with your new password.
        </p>
      )}
      <LoginForm callbackURL={callbackURL} />
      <SocialLoginDivider />
      <SocialLoginButtons callbackURL={callbackURL} />
    </AuthPageContainer>
  );
}
