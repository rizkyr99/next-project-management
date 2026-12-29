import type { Metadata } from 'next';
import { McpContent } from '../_components/mcp-content';

export const metadata: Metadata = {
  title: 'Tide MCP for AI Agents',
  description:
    'Connect Claude, Gemini, Cursor or Antigravity directly to your Tide workspaces via Tide’s built-in OAuth 2.1 Remote MCP server.',
  alternates: { canonical: '/mcp' },
};

export default function McpPage() {
  return <McpContent />;
}
