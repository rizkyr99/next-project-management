import { McpContent } from '../_components/mcp-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Tide MCP for AI Agents',
  description:
    'Connect Claude, Gemini, Cursor or Antigravity directly to your Tide workspaces via Tide’s built-in OAuth 2.1 Remote MCP server.',
  path: '/mcp',
  card: 'mcp',
});

export default function McpPage() {
  return <McpContent />;
}
