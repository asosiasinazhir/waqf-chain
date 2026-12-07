import { serve } from '@hono/node-server';
import { loadConfig, redactConfig } from '@waqf/config';
import { PrismaClient } from '@waqf/prisma';
import { createApp } from './app.js';
import { PrismaLedgerRepository } from './repository.js';

const config = loadConfig();
const prisma = new PrismaClient();
const repo = new PrismaLedgerRepository(prisma);
const app = createApp({ repo, config });

const server = serve(
  {
    fetch: app.fetch,
    hostname: config.apiHost,
    port: config.apiPort,
  },
  (info) => {
    console.log(
      `🚀 WAQF CHAIN API running on http://${info.address}:${info.port} (org: ${config.nazhir.orgSlug})`
    );
    if (process.env.DEBUG_CONFIG === 'true') {
      console.log('Config:', JSON.stringify(redactConfig(config)));
    }
  }
);

async function shutdown(signal: string) {
  console.log(`\n🛑 Received ${signal}, shutting down WAQF CHAIN API...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
