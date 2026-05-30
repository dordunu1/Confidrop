import 'dotenv/config';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { loadEnv } from './env.js';
import { issueRoutes } from './routes/issue.js';

const env = loadEnv();
const app = new Hono();

app.use(
  '*',
  cors({
    origin: env.allowedOrigins,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.get('/health', (c) =>
  c.json({ ok: true, service: 'confidrop-contracting', chainId: env.chainId }),
);

app.route('/api/airdrop', issueRoutes(env));

serve(
  {
    fetch: app.fetch,
    port: env.port,
  },
  (info) => {
    console.log(`ConfiDrop contracting server listening on http://localhost:${info.port}`);
    console.log(`Relayer web origin: ${env.relayerWebOrigin}`);
  },
);
