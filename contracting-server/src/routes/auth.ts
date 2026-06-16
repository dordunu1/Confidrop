import type { ServerEnv } from '../env.js';

export function checkIssueApiAuth(
  c: { req: { header: (name: string) => string | undefined } },
  env: ServerEnv,
): globalThis.Response | null {
  if (!env.issueApiSecret) return null;
  const header = c.req.header('Authorization');
  const expected = `Bearer ${env.issueApiSecret}`;
  if (header !== expected) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}
