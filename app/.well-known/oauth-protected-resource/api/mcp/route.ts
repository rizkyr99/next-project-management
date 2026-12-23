import { auth } from '@/lib/auth';
import { oAuthProtectedResourceMetadata } from 'better-auth/plugins';

const handler = oAuthProtectedResourceMetadata(auth);

export const GET = handler;

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}
