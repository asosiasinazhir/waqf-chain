import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { PrismaClient } from '@waqf/prisma';

const app = new Hono();
const prisma = new PrismaClient();

// Middleware
app.use('*', cors());
app.use('*', logger());

// Health check
app.get('/', (c) => c.json({
  name: 'WAQF CHAIN API',
  version: '0.1.0-alpha',
  status: 'ok',
  timestamp: new Date().toISOString(),
}));

// GET all blocks
app.get('/api/v1/blocks', async (c) => {
  const limit = parseInt(c.req.query('limit') || '50');
  const offset = parseInt(c.req.query('offset') || '0');

  const [blocks, total] = await Promise.all([
    prisma.ledgerBlock.findMany({
      orderBy: { index: 'desc' },
      take: limit,
      skip: offset,
    }),
    prisma.ledgerBlock.count(),
  ]);

  return c.json({
    success: true,
    data: blocks,
    meta: { total, limit, offset },
  });
});

// GET single block + verify
app.get('/api/v1/blocks/:hash/verify', async (c) => {
  const hash = c.req.param('hash');
  const block = await prisma.ledgerBlock.findUnique({ where: { hash } });

  if (!block) return c.json({ success: false, error: 'Block not found' }, 404);

  const { verifyBlockIntegrity } = await import('@waqf/core');
  const valid = verifyBlockIntegrity(block as any);

  return c.json({
    success: true,
    data: { block, integrity: valid },
  });
});

// GET programs
app.get('/api/v1/programs', async (c) => {
  const programs = await prisma.program.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
  });
  return c.json({ success: true, data: programs });
});

// GET dashboard stats
app.get('/api/v1/dashboard/stats', async (c) => {
  const [totalBlocks, totalPrograms, latestBlock] = await Promise.all([
    prisma.ledgerBlock.count(),
    prisma.program.count(),
    prisma.ledgerBlock.findFirst({ orderBy: { index: 'desc' } }),
  ]);

  return c.json({
    success: true,
    data: {
      totalBlocks,
      totalPrograms,
      latestBlockIndex: latestBlock?.index || 0,
      latestBlockHash: latestBlock?.hash || null,
      updatedAt: new Date().toISOString(),
    },
  });
});

// Server start
const port = process.env.API_PORT || 3001;
console.log(`🚀 WAQF API running on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
