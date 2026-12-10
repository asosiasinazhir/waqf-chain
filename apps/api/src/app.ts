import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { ZodError } from 'zod';
import {
  GENESIS_PREV_HASH,
  computeFinancialSummary,
  getMerkleProof,
  getMerkleRoot,
  validateBlockCompliance,
  verifyBlockIntegrity,
  verifyBlockSignature,
  verifyChain,
  verifyGovernanceAnchorBundle,
  verifyMerkleProof,
  type BlockData,
} from '@waqf/core';
import type { WaqfConfig } from '@waqf/config';
import {
  buildAnchorPayload,
  createAnchorProvider,
  verifyAnchorAgainstBlocks,
} from '@waqf/anchor';
import {
  formatLpjCsv,
  formatLpjMarkdown,
  generateLpjReport,
} from '@waqf/lpj';
import { requireApiKey } from './middleware/auth.js';
import {
  ConflictError,
  NotFoundError,
  type LedgerRepository,
} from './repository.js';
import {
  anchorGovernanceBundleRequestSchema,
  createAnchorSchema,
  createAssetSchema,
  createBlockSchema,
  createProgramSchema,
  governanceAnchorBundleSchema,
  updateAssetSchema,
  updateConfigSchema,
  updateProgramSchema,
  verifyProofSchema,
} from './schemas.js';

export interface CreateAppOptions {
  repo: LedgerRepository;
  config: WaqfConfig;
  enableLogger?: boolean;
}

function parseIntParam(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new SyntaxError('Request body must be valid JSON.');
  }
}

export function createApp({
  repo,
  config,
  enableLogger = true,
}: CreateAppOptions): Hono {
  const app = new Hono();

  app.use(
    '*',
    cors({
      origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((s) => s.trim()),
    })
  );

  if (enableLogger) {
    app.use('*', logger());
  }

  const writeGuard = requireApiKey(config.apiKey);

  // Health & root
  app.get('/', (c) =>
    c.json({
      name: 'WAQF CHAIN API',
      version: '0.1.0',
      status: 'ok',
      timestamp: new Date().toISOString(),
    })
  );

  app.get('/health', async (c) => {
    try {
      const stats = await repo.listBlocks({ limit: 1, offset: 0 });
      return c.json({
        success: true,
        status: 'healthy',
        totalBlocks: stats.total,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return c.json(
        {
          success: false,
          status: 'unhealthy',
          error: err instanceof Error ? err.message : 'Database check failed',
        },
        503
      );
    }
  });

  // Config
  app.get('/api/v1/config', async (c) => {
    const dbConfig = await repo.getConfig();
    return c.json({
      success: true,
      data: dbConfig ?? {
        orgName: config.nazhir.orgName,
        orgSlug: config.nazhir.orgSlug,
        registrationNumber: config.nazhir.bwiReg ?? null,
        currency: config.nazhir.currency,
        timezone: config.nazhir.timezone,
        locale: 'id',
        publicKey: config.signingPublicKey ?? null,
        blockchainAnchor: config.anchor.mode === 'polygon',
      },
    });
  });

  app.put('/api/v1/config', writeGuard, async (c) => {
    const body = updateConfigSchema.parse(await readJsonBody(c.req.raw));
    const saved = await repo.upsertConfig(body);
    return c.json({ success: true, data: saved });
  });

  // Dashboard Stats
  app.get('/api/v1/dashboard/stats', async (c) => {
    const [orderedBlocks, programs, assets, latestAnchor, dbConfig] =
      await Promise.all([
        repo.listAllBlocksOrdered(),
        repo.listPrograms(false),
        repo.listAssets(),
        repo.getLatestAnchor(),
        repo.getConfig(),
      ]);

    const chainCheck = verifyChain(orderedBlocks);
    const financialSummary = computeFinancialSummary(orderedBlocks);
    const activeAssets = assets.filter((a) => a.status !== 'DISPOSED');
    const totalAssetBookValue = activeAssets.reduce((sum, a) => sum + a.bookValue, 0);
    const latestBlock =
      orderedBlocks.length > 0 ? orderedBlocks[orderedBlocks.length - 1] : null;

    const programTotals = new Map<
      string,
      { principal: number; yieldAmount: number; disbursed: number; blockCount: number }
    >();
    for (const b of orderedBlocks) {
      const pid = b.programId || b.data.programId;
      const cur = programTotals.get(pid) ?? {
        principal: 0,
        yieldAmount: 0,
        disbursed: 0,
        blockCount: 0,
      };
      cur.blockCount += 1;
      if (b.data.type === 'INCOME' || b.data.type === 'BATCH_SETTLEMENT') {
        cur.principal += b.data.amount;
      } else if (b.data.type === 'YIELD') {
        cur.yieldAmount += b.data.amount;
      } else if (b.data.type === 'ALLOCATION') {
        cur.disbursed += b.data.amount;
      }
      programTotals.set(pid, cur);
    }

    const programSummaries = programs.map((p) => ({
      ...p,
      totals: programTotals.get(p.id) ?? {
        principal: 0,
        yieldAmount: 0,
        disbursed: 0,
        blockCount: 0,
      },
    }));

    return c.json({
      success: true,
      data: {
        organization: dbConfig
          ? {
              orgName: dbConfig.orgName,
              orgSlug: dbConfig.orgSlug,
              registrationNumber: dbConfig.registrationNumber,
              currency: dbConfig.currency,
            }
          : {
              orgName: config.nazhir.orgName,
              orgSlug: config.nazhir.orgSlug,
              registrationNumber: config.nazhir.bwiReg ?? null,
              currency: config.nazhir.currency,
            },
        totalBlocks: orderedBlocks.length,
        totalPrograms: programs.length,
        totalAssets: activeAssets.length,
        totalAssetBookValue,
        latestBlockIndex: latestBlock ? latestBlock.index : 0,
        latestBlockHash: latestBlock ? latestBlock.hash : null,
        chainValid: chainCheck.valid,
        brokenAtIndex: chainCheck.brokenAtIndex ?? null,
        merkleRoot: chainCheck.merkleRoot,
        latestAnchor,
        financialSummary,
        programSummaries,
        updatedAt: new Date().toISOString(),
      },
    });
  });

  // Blocks
  app.get('/api/v1/blocks', async (c) => {
    const limit = parseIntParam(c.req.query('limit'), 50, 1, 200);
    const offset = parseIntParam(c.req.query('offset'), 0, 0, 1_000_000);
    const programId = c.req.query('programId') || undefined;
    const type = c.req.query('type') || undefined;
    const fundAccount = c.req.query('fundAccount') || undefined;
    const q = c.req.query('q') || undefined;

    const { blocks, total } = await repo.listBlocks({
      limit,
      offset,
      programId,
      type,
      fundAccount,
      q,
    });

    return c.json({
      success: true,
      data: blocks,
      meta: { total, limit, offset },
    });
  });

  app.post('/api/v1/blocks', writeGuard, async (c) => {
    const parsed = createBlockSchema.parse(await readJsonBody(c.req.raw));
    const blockData: BlockData = {
      type: parsed.type,
      programId: parsed.programId,
      amount: parsed.amount,
      currency: parsed.currency,
      ...(parsed.fundAccount ? { fundAccount: parsed.fundAccount } : {}),
      ...(parsed.source ? { source: parsed.source } : {}),
      ...(parsed.description ? { description: parsed.description } : {}),
      ...(parsed.evidenceHash ? { evidenceHash: parsed.evidenceHash } : {}),
      ...(parsed.ikrar ? { ikrar: parsed.ikrar } : {}),
      ...(parsed.mdrIntegrity ? { mdrIntegrity: parsed.mdrIntegrity } : {}),
      ...(parsed.batchSettlement ? { batchSettlement: parsed.batchSettlement } : {}),
      ...(parsed.correctionOfHash ? { correctionOfHash: parsed.correctionOfHash } : {}),
      ...(parsed.metadata ? { metadata: parsed.metadata } : {}),
    };

    const compliance = validateBlockCompliance(blockData);
    if (!compliance.compliant) {
      return c.json(
        {
          success: false,
          error: 'Transaction violates ANI / PSAK 112 compliance rules',
          compliance,
        },
        422
      );
    }

    const block = await repo.appendBlock({
      data: blockData,
      signingPrivateKey: config.signingPrivateKey,
    });

    return c.json(
      {
        success: true,
        data: block,
        compliance,
      },
      201
    );
  });

  app.get('/api/v1/blocks/:hash', async (c) => {
    const hash = c.req.param('hash');
    const block = await repo.findBlockByHash(hash);
    if (!block) {
      return c.json({ success: false, error: 'Block not found' }, 404);
    }
    return c.json({ success: true, data: block });
  });

  app.get('/api/v1/blocks/:hash/verify', async (c) => {
    const hash = c.req.param('hash');
    const orderedBlocks = await repo.listAllBlocksOrdered();
    const block = orderedBlocks.find((b) => b.hash === hash);
    if (!block) {
      return c.json({ success: false, error: 'Block not found' }, 404);
    }

    const dbConfig = await repo.getConfig();
    const publicKey = dbConfig?.publicKey || config.signingPublicKey || null;

    const integrity = verifyBlockIntegrity(block);
    const prevLinkValid =
      block.index === 0
        ? block.prevHash === GENESIS_PREV_HASH
        : orderedBlocks.some(
            (prev) => prev.index === block.index - 1 && prev.hash === block.prevHash
          );

    const signatureValid =
      block.signature && publicKey
        ? verifyBlockSignature(block.hash, block.signature, publicKey)
        : null;

    const merkleProof = getMerkleProof(orderedBlocks, block.hash);
    const compliance = validateBlockCompliance(block.data);
    const valid = integrity && prevLinkValid && signatureValid !== false;

    return c.json({
      success: true,
      data: {
        block,
        valid,
        integrity,
        prevLinkValid,
        signatureValid,
        merkleProof,
        compliance,
      },
    });
  });

  app.get('/api/v1/blocks/:hash/proof', async (c) => {
    const hash = c.req.param('hash');
    const orderedBlocks = await repo.listAllBlocksOrdered();
    const proof = getMerkleProof(orderedBlocks, hash);
    if (!proof) {
      return c.json({ success: false, error: 'Block not found' }, 404);
    }
    return c.json({ success: true, data: proof });
  });

  // Chain & Merkle Proof Verification
  app.get('/api/v1/verify/chain', async (c) => {
    const [orderedBlocks, dbConfig, latestAnchor] = await Promise.all([
      repo.listAllBlocksOrdered(),
      repo.getConfig(),
      repo.getLatestAnchor(),
    ]);

    const verification = verifyChain(orderedBlocks);
    const publicKey = dbConfig?.publicKey || config.signingPublicKey || null;

    let totalSigned = 0;
    let validSignatures = 0;
    const invalidSignatureIndices: number[] = [];

    for (const blk of orderedBlocks) {
      if (blk.signature) {
        totalSigned += 1;
        if (publicKey) {
          if (verifyBlockSignature(blk.hash, blk.signature, publicKey)) {
            validSignatures += 1;
          } else {
            invalidSignatureIndices.push(blk.index);
          }
        }
      }
    }

    const anchorVerification = latestAnchor
      ? verifyAnchorAgainstBlocks(orderedBlocks, latestAnchor)
      : null;

    return c.json({
      success: true,
      data: {
        ...verification,
        signatureChecks: {
          hasPublicKey: Boolean(publicKey),
          totalSigned,
          validSignatures,
          invalidSignatureIndices,
        },
        latestAnchor,
        anchorVerification,
      },
    });
  });

  app.post('/api/v1/verify/proof', async (c) => {
    const proof = verifyProofSchema.parse(await readJsonBody(c.req.raw));
    const valid = verifyMerkleProof(proof);
    return c.json({
      success: true,
      data: {
        valid,
        blockHash: proof.blockHash,
        blockIndex: proof.blockIndex,
        root: proof.root,
      },
    });
  });

  // Programs
  app.get('/api/v1/programs', async (c) => {
    const includeArchived = c.req.query('all') === 'true';
    const programs = await repo.listPrograms(includeArchived);
    return c.json({ success: true, data: programs });
  });

  app.get('/api/v1/programs/:slug', async (c) => {
    const slug = c.req.param('slug');
    const program = await repo.findProgramBySlug(slug);
    if (!program) {
      return c.json({ success: false, error: 'Program not found' }, 404);
    }
    const [assets, blockList] = await Promise.all([
      repo.listAssets(program.id),
      repo.listBlocks({ limit: 50, offset: 0, programId: program.id }),
    ]);
    return c.json({
      success: true,
      data: {
        program,
        assets,
        recentBlocks: blockList.blocks,
        totalBlocks: blockList.total,
      },
    });
  });

  app.post('/api/v1/programs', writeGuard, async (c) => {
    const input = createProgramSchema.parse(await readJsonBody(c.req.raw));
    const created = await repo.createProgram(input);
    return c.json({ success: true, data: created }, 201);
  });

  app.patch('/api/v1/programs/:id', writeGuard, async (c) => {
    const id = c.req.param('id');
    const input = updateProgramSchema.parse(await readJsonBody(c.req.raw));
    const updated = await repo.updateProgram(id, input);
    if (!updated) {
      return c.json({ success: false, error: 'Program not found' }, 404);
    }
    return c.json({ success: true, data: updated });
  });

  // Assets
  app.get('/api/v1/assets', async (c) => {
    const programId = c.req.query('programId') || undefined;
    const assets = await repo.listAssets(programId);
    return c.json({ success: true, data: assets });
  });

  app.post('/api/v1/assets', writeGuard, async (c) => {
    const input = createAssetSchema.parse(await readJsonBody(c.req.raw));
    const created = await repo.createAsset(input);
    return c.json({ success: true, data: created }, 201);
  });

  app.patch('/api/v1/assets/:id', writeGuard, async (c) => {
    const id = c.req.param('id');
    const input = updateAssetSchema.parse(await readJsonBody(c.req.raw));
    const updated = await repo.updateAsset(id, input);
    if (!updated) {
      return c.json({ success: false, error: 'Asset not found' }, 404);
    }
    return c.json({ success: true, data: updated });
  });

  // Anchors
  app.get('/api/v1/anchors', async (c) => {
    const limit = parseIntParam(c.req.query('limit'), 20, 1, 100);
    const anchors = await repo.listAnchors(limit);
    return c.json({ success: true, data: anchors });
  });

  app.post('/api/v1/anchors', writeGuard, async (c) => {
    let raw: unknown = {};
    const text = await c.req.text();
    if (text.trim()) {
      try {
        raw = JSON.parse(text);
      } catch {
        throw new SyntaxError('Request body must be valid JSON.');
      }
    }
    const parsed = createAnchorSchema.parse(raw);

    const orderedBlocks = await repo.listAllBlocksOrdered();
    if (orderedBlocks.length === 0) {
      return c.json(
        { success: false, error: 'Cannot anchor an empty ledger.' },
        400
      );
    }

    const chainCheck = verifyChain(orderedBlocks);
    if (!chainCheck.valid) {
      return c.json(
        {
          success: false,
          error: `Refusing to anchor corrupted ledger (broken at index #${chainCheck.brokenAtIndex})`,
          chainVerification: chainCheck,
        },
        422
      );
    }

    const dbConfig = await repo.getConfig();
    const orgSlug = dbConfig?.orgSlug || config.nazhir.orgSlug;
    const payload = buildAnchorPayload(orgSlug, orderedBlocks);

    const provider = createAnchorProvider({
      ...config.anchor,
      mode: parsed.provider || config.anchor.mode,
    });
    const result = await provider.anchor(payload);

    const saved = await repo.createAnchorRecord({
      merkleRoot: payload.merkleRoot,
      fromBlockIndex: payload.fromBlockIndex,
      toBlockIndex: payload.toBlockIndex,
      blockCount: payload.blockCount,
      provider: result.provider,
      externalRef: result.externalRef,
      externalUrl: result.externalUrl ?? null,
      payload: result.payload,
      anchoredAt: result.anchoredAt,
    });

    return c.json({ success: true, data: saved }, 201);
  });

  // Agentic Governance Anchor Bundle Verifier & Ledger Anchoring (waqf-governance-anchor-v1)
  app.post('/api/v1/governance/verify-bundle', async (c) => {
    const raw = await readJsonBody(c.req.raw);
    const candidate =
      raw && typeof raw === 'object' && 'bundle' in raw
        ? (raw as { bundle: unknown }).bundle
        : raw;
    const bundle = governanceAnchorBundleSchema.parse(candidate);
    const verification = verifyGovernanceAnchorBundle(bundle);
    if (!verification.valid) {
      return c.json(
        {
          success: false,
          error: 'Governance bundle failed cryptographic or Sharia policy verification.',
          data: verification,
        },
        422
      );
    }
    return c.json({ success: true, data: verification });
  });

  app.post('/api/v1/governance/anchor-bundle', writeGuard, async (c) => {
    const parsed = anchorGovernanceBundleRequestSchema.parse(
      await readJsonBody(c.req.raw)
    );
    const verification = verifyGovernanceAnchorBundle(parsed.bundle);
    if (!verification.valid) {
      return c.json(
        {
          success: false,
          error: 'Governance bundle failed cryptographic or Sharia policy verification.',
          verification,
        },
        422
      );
    }

    const program = await repo.findProgramById(parsed.programId);
    if (!program) {
      throw new NotFoundError(`Program '${parsed.programId}' not found.`);
    }

    const bundle = parsed.bundle;
    const snap = bundle.policy_snapshot;
    const blockData: BlockData = {
      type: 'MDR_SUBSIDY',
      programId: parsed.programId,
      amount: 1,
      currency: 'IDR',
      fundAccount: 'OPERASIONAL_NAZHIR',
      source: 'waqf-agentic-workflow',
      description:
        parsed.description?.trim() ||
        `NAEOS governance anchor ${bundle.bundle_id} (node=${bundle.node_id}, epoch=${snap.policy_epoch}, entries=${bundle.entry_count})`,
      evidenceHash: bundle.bundle_digest.toLowerCase(),
      metadata: {
        governanceAnchor: {
          contract: bundle.contract,
          bundle_id: bundle.bundle_id,
          node_id: bundle.node_id,
          policy_epoch: snap.policy_epoch,
          policy_hash: snap.policy_hash.toLowerCase(),
          entry_count: bundle.entry_count,
          head_record_hash: bundle.head_record_hash.toLowerCase(),
          sub_ledger_merkle_root: bundle.sub_ledger_merkle_root.toLowerCase(),
        },
      },
    };

    const compliance = validateBlockCompliance(blockData);
    if (!compliance.compliant) {
      return c.json(
        {
          success: false,
          error: 'Governance anchor block violates ANI / PSAK 112 compliance rules.',
          compliance,
        },
        422
      );
    }

    const block = await repo.appendBlock({
      data: blockData,
      signingPrivateKey: config.signingPrivateKey,
    });

    return c.json(
      {
        success: true,
        data: block,
        verification,
        compliance,
      },
      201
    );
  });

  // LPJ BWI / PSAK 112 Report Export
  app.get('/api/v1/reports/lpj', async (c) => {
    const [orderedBlocks, programs, assets, latestAnchor, dbConfig] =
      await Promise.all([
        repo.listAllBlocksOrdered(),
        repo.listPrograms(true),
        repo.listAssets(),
        repo.getLatestAnchor(),
        repo.getConfig(),
      ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultFromYear = new Date().getUTCFullYear();
    const earliestBlockYear =
      orderedBlocks.length > 0
        ? new Date(orderedBlocks[0].timestamp).getUTCFullYear()
        : defaultFromYear;
    const defaultFrom = `${Math.min(defaultFromYear, earliestBlockYear)}-01-01`;

    const from = c.req.query('from') || defaultFrom;
    const to = c.req.query('to') || todayStr;
    const format = (c.req.query('format') || 'json').toLowerCase();

    if (!['json', 'markdown', 'md', 'csv'].includes(format)) {
      return c.json(
        { success: false, error: "Unsupported format. Use 'json', 'markdown', or 'csv'." },
        400
      );
    }

    const report = generateLpjReport({
      orgName: dbConfig?.orgName || config.nazhir.orgName,
      orgSlug: dbConfig?.orgSlug || config.nazhir.orgSlug,
      registrationNumber: dbConfig?.registrationNumber ?? config.nazhir.bwiReg ?? null,
      currency: dbConfig?.currency || config.nazhir.currency,
      period: { from, to },
      blocks: orderedBlocks,
      programs,
      assets,
      latestAnchor: latestAnchor
        ? {
            provider: latestAnchor.provider,
            merkleRoot: latestAnchor.merkleRoot,
            externalRef: latestAnchor.externalRef,
            externalUrl: latestAnchor.externalUrl,
            anchoredAt: latestAnchor.anchoredAt.toISOString(),
          }
        : null,
    });

    const filenameBase = `lpj-${report.organization.orgSlug}-${from}_${to}`;

    if (format === 'markdown' || format === 'md') {
      return c.text(formatLpjMarkdown(report), 200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filenameBase}.md"`,
      });
    }

    if (format === 'csv') {
      return c.text(formatLpjCsv(report), 200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filenameBase}.csv"`,
      });
    }

    return c.json({ success: true, data: report });
  });

  // Global error handler
  app.onError((err, c) => {
    if (err instanceof ZodError) {
      return c.json(
        {
          success: false,
          error: 'Validation error',
          details: err.issues,
        },
        400
      );
    }

    if (err instanceof SyntaxError) {
      return c.json({ success: false, error: err.message }, 400);
    }

    if (err instanceof NotFoundError) {
      return c.json({ success: false, error: err.message }, 404);
    }

    if (err instanceof ConflictError) {
      return c.json({ success: false, error: err.message }, 409);
    }

    if (err instanceof Error && /Invalid period|Period start date/i.test(err.message)) {
      return c.json({ success: false, error: err.message }, 400);
    }

    console.error('[API Error]', err);
    return c.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      },
      500
    );
  });

  return app;
}

export { getMerkleRoot };
