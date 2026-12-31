import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { oauthConsent, user as userTable } from '@/db/schema';
import { auth } from '@/lib/auth';

export interface McpActor {
  userId: string;
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
  clientId: string;
  scopes: string[];
}

export const MCP_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

function requestOrigin(req: Request): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall back to request URL origin.
    }
  }
  return new URL(req.url).origin;
}

/**
 * Validates the Bearer OAuth access token issued by Better Auth's mcp() plugin.
 *
 * Better Auth 1.4.10's `getMcpSession` does not enforce `accessTokenExpiresAt`,
 * so we explicitly verify token expiry and confirm the user still exists and
 * hasn't disconnected the app (features/mcp/connected-apps.ts).
 */
export async function authenticateMcpRequest(req: Request): Promise<McpActor | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !/^Bearer\s+\S+/i.test(authHeader)) {
    return null;
  }

  const session = await auth.api.getMcpSession({ headers: req.headers });
  if (!session || !session.userId) {
    return null;
  }

  if (session.accessTokenExpiresAt && new Date(session.accessTokenExpiresAt).getTime() <= Date.now()) {
    return null;
  }

  const [foundUser] = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
    })
    .from(userTable)
    .where(
      and(
        eq(userTable.id, session.userId),
        sql`not exists (
          select 1 from ${oauthConsent}
          where ${oauthConsent.userId} = ${session.userId}
            and ${oauthConsent.clientId} = ${session.clientId}
            and not ${oauthConsent.consentGiven}
        )`,
      ),
    )
    .limit(1);

  if (!foundUser) {
    return null;
  }

  return {
    userId: foundUser.id,
    user: foundUser,
    clientId: session.clientId,
    scopes: typeof session.scopes === 'string' ? session.scopes.split(/\s+/).filter(Boolean) : [],
  };
}

/**
 * Standard RFC 9728 / MCP 401 challenge pointing clients to the protected
 * resource metadata document for automatic OAuth 2.1 discovery.
 */
export function unauthorizedMcpResponse(req: Request): Response {
  const origin = requestOrigin(req);
  const wwwAuthenticate = `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`;

  return Response.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: Authentication required',
      },
      id: null,
    },
    {
      status: 401,
      headers: {
        ...MCP_CORS_HEADERS,
        'WWW-Authenticate': wwwAuthenticate,
      },
    },
  );
}

export function withMcpCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [key, value] of Object.entries(MCP_CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}
