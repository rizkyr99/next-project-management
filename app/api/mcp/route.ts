import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {
  MCP_CORS_HEADERS,
  authenticateMcpRequest,
  unauthorizedMcpResponse,
  withMcpCors,
} from '@/features/mcp/auth';
import { createTideMcpServer } from '@/features/mcp/server';
import { LIMITS, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: MCP_CORS_HEADERS,
  });
}

export async function POST(req: Request) {
  const actor = await authenticateMcpRequest(req);
  if (!actor) {
    return unauthorizedMcpResponse(req);
  }

  const rl = await rateLimit(`mcp:${actor.userId}`, LIMITS.mcp);
  if (!rl.success) {
    return Response.json(
      {
        jsonrpc: '2.0',
        error: {
          code: -32029,
          message: 'Rate limit exceeded. Please try again shortly.',
        },
        id: null,
      },
      {
        status: 429,
        headers: {
          ...MCP_CORS_HEADERS,
          'Retry-After': String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))),
        },
      },
    );
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = createTideMcpServer(actor);

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(req);
    return withMcpCors(response);
  } finally {
    await server.close().catch(() => {});
  }
}

/**
 * Stateless Streamable HTTP server: return 401 with RFC 9728 discovery metadata
 * when unauthenticated, and 405 when authenticated (SSE GET streams are not used).
 */
export async function GET(req: Request) {
  const actor = await authenticateMcpRequest(req);
  if (!actor) {
    return unauthorizedMcpResponse(req);
  }
  return new Response('Method Not Allowed', {
    status: 405,
    headers: { ...MCP_CORS_HEADERS, Allow: 'POST, OPTIONS' },
  });
}

export async function DELETE(req: Request) {
  const actor = await authenticateMcpRequest(req);
  if (!actor) {
    return unauthorizedMcpResponse(req);
  }
  return new Response('Method Not Allowed', {
    status: 405,
    headers: { ...MCP_CORS_HEADERS, Allow: 'POST, OPTIONS' },
  });
}
