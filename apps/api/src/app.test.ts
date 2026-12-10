import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadConfig, type WaqfConfig } from '@waqf/config';
import {
  computeGovernanceBundleDigest,
  computeGovernanceEntryRecordHash,
  computeSubLedgerMerkleRoot,
  generateSigningKeyPair,
  GENESIS_PREV_HASH,
  sha256,
  type WaqfGovernanceAnchorBundle,
  type WaqfGovernanceAuditEntry,
} from '@waqf/core';
import { createApp } from './app.js';
import { InMemoryLedgerRepository } from './repository.js';

describe('@waqf/api integration', () => {
  let repo: InMemoryLedgerRepository;
  let config: WaqfConfig;
  let app: ReturnType<typeof createApp>;
  let tempDir: string;
  let keys: ReturnType<typeof generateSigningKeyPair>;

  beforeEach(() => {
    repo = new InMemoryLedgerRepository();
    keys = generateSigningKeyPair();
    tempDir = mkdtempSync(join(tmpdir(), 'waqf-api-test-'));
    config = loadConfig({
      API_KEY: 'secret-test-key',
      NAZHIR_ORG_NAME: 'Nazhir Test Foundation',
      NAZHIR_ORG_SLUG: 'nazhir-test',
      NAZHIR_BWI_REG: '3.3.99999',
      LEDGER_SIGNING_PRIVATE_KEY: keys.privateKeyPem,
      LEDGER_SIGNING_PUBLIC_KEY: keys.publicKeyPem,
      ANCHOR_MODE: 'file',
      ANCHOR_FILE_PATH: join(tempDir, 'anchors.jsonl'),
    });
    app = createApp({ repo, config, enableLogger: false });
  });

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: 'Bearer secret-test-key',
  });

  it('serves health & config endpoints and enforces API key on write endpoints', async () => {
    const health = await app.request('/health');
    expect(health.status).toBe(200);
    const healthJson = (await health.json()) as any;
    expect(healthJson.status).toBe('healthy');

    const unauth = await app.request('/api/v1/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', slug: 'test-prog' }),
    });
    expect(unauth.status).toBe(401);

    const wrongKey = await app.request('/api/v1/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': 'wrong' },
      body: JSON.stringify({ name: 'Test', slug: 'test-prog' }),
    });
    expect(wrongKey.status).toBe(401);

    const putCfg = await app.request('/api/v1/config', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({
        orgName: 'ANI Digital Test',
        orgSlug: 'ani-digital-test',
        registrationNumber: '3.3.12345',
        publicKey: keys.publicKeyPem,
      }),
    });
    expect(putCfg.status).toBe(200);
    const getCfg = (await (await app.request('/api/v1/config')).json()) as any;
    expect(getCfg.data.orgSlug).toBe('ani-digital-test');
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('enforces ANI / PSAK 112 rules (422) and runs full ledger -> verify -> proof -> anchor -> LPJ flow', async () => {
    // 1. Reject invalid program allocation ratio (>10% operational)
    const badProg = await app.request('/api/v1/programs', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        name: 'Program Bad Ratio',
        slug: 'bad-ratio',
        allocationRatio: { program: 40, reinvestasi: 40, operasional: 20 },
      }),
    });
    expect(badProg.status).toBe(400);

    // 2. Create valid program & asset
    const progRes = await app.request('/api/v1/programs', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        name: 'Wakaf Agro API',
        slug: 'wakaf-agro-api',
        type: 'WAKAF_PRODUKTIF',
        targetAmount: 200_000_000,
      }),
    });
    expect(progRes.status).toBe(201);
    const programId = ((await progRes.json()) as any).data.id;

    const assetRes = await app.request('/api/v1/assets', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        name: 'Sukuk Wakaf',
        slug: 'sukuk-wakaf-api',
        category: 'INVESTASI_SYARIAH',
        bookValue: 75_000_000,
        programId,
      }),
    });
    expect(assetRes.status).toBe(201);

    // 3. Reject unidentified deposit without ikrar (422)
    const unidRes = await app.request('/api/v1/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'INCOME',
        programId,
        amount: 50_000_000,
        fundAccount: 'WAKAF_ABADI',
      }),
    });
    expect(unidRes.status).toBe(422);

    // 4. Reject EXPENSE from WAKAF_ABADI (422)
    const badExp = await app.request('/api/v1/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'EXPENSE',
        programId,
        amount: 500_000,
        fundAccount: 'WAKAF_ABADI',
      }),
    });
    expect(badExp.status).toBe(422);

    // 5. Record valid INCOME with ikrar & MDR protection, BATCH_SETTLEMENT, YIELD, EXPENSE
    const b0Res = await app.request('/api/v1/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'INCOME',
        programId,
        amount: 100_000_000,
        fundAccount: 'WAKAF_ABADI',
        ikrar: {
          wakifName: 'Ibu Fatimah',
          aiwNumber: 'AIW-999',
          akadType: 'WAKAF_UANG_ABADI',
          declaredAt: '2026-06-01T00:00:00.000Z',
        },
        mdrIntegrity: {
          grossAmount: 100_000_000,
          gatewayFee: 500_000,
          subsidyAmount: 500_000,
          subsidySourceAccount: 'INFAK_TALANGAN',
          netPrincipalAmount: 100_000_000,
        },
      }),
    });
    expect(b0Res.status).toBe(201);
    const b0 = ((await b0Res.json()) as any).data;
    expect(b0.index).toBe(0);
    expect(b0.signature).toBeTruthy();

    const b1Res = await app.request('/api/v1/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'BATCH_SETTLEMENT',
        programId,
        amount: 10_000_000,
        fundAccount: 'WAKAF_ABADI',
        batchSettlement: {
          batchId: 'BATCH-01',
          settlementDate: '2026-06-02',
          bankReference: 'BSI-001',
          itemCount: 25,
          subLedgerMerkleRoot: computeSubLedgerMerkleRoot(['a', 'b', 'c']),
          totalAmount: 10_000_000,
        },
      }),
    });
    expect(b1Res.status).toBe(201);

    const b2Res = await app.request('/api/v1/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'YIELD',
        programId,
        amount: 10_000_000,
        fundAccount: 'HASIL_PENGELOLAAN',
      }),
    });
    expect(b2Res.status).toBe(201);

    const b3Res = await app.request('/api/v1/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'EXPENSE',
        programId,
        amount: 800_000,
        fundAccount: 'OPERASIONAL_NAZHIR',
      }),
    });
    expect(b3Res.status).toBe(201);

    // 6. Verify single block, proof, & full chain
    const vBlock = (await (
      await app.request(`/api/v1/blocks/${b0.hash}/verify`)
    ).json()) as any;
    expect(vBlock.data.valid).toBe(true);
    expect(vBlock.data.signatureValid).toBe(true);

    const proofJson = (await (
      await app.request(`/api/v1/blocks/${b0.hash}/proof`)
    ).json()) as any;
    const verifyProofRes = (await (
      await app.request('/api/v1/verify/proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proofJson.data),
      })
    ).json()) as any;
    expect(verifyProofRes.data.valid).toBe(true);

    // 7. Create external anchor & verify chain matches anchor
    const anchorRes = await app.request('/api/v1/anchors', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ provider: 'FILE' }),
    });
    expect(anchorRes.status).toBe(201);

    const chainRes = (await (await app.request('/api/v1/verify/chain')).json()) as any;
    expect(chainRes.data.valid).toBe(true);
    expect(chainRes.data.totalBlocks).toBe(4);
    expect(chainRes.data.signatureChecks.validSignatures).toBe(4);
    expect(chainRes.data.anchorVerification.valid).toBe(true);

    // 8. Dashboard stats & LPJ exports (json, markdown, csv)
    const stats = (await (await app.request('/api/v1/dashboard/stats')).json()) as any;
    expect(stats.data.financialSummary.totalPrincipalAbadi).toBe(110_000_000);
    expect(stats.data.financialSummary.nazhirFeeRatioPct).toBe(8);
    expect(stats.data.totalAssetBookValue).toBe(75_000_000);

    const lpjMd = await app.request('/api/v1/reports/lpj?format=markdown');
    expect(lpjMd.status).toBe(200);
    expect(await lpjMd.text()).toContain('PSAK 112 & BWI');

    const lpjCsv = await app.request('/api/v1/reports/lpj?format=csv');
    expect(lpjCsv.status).toBe(200);
    expect(await lpjCsv.text()).toContain('TotalPrincipalAbadi');

    // 9. Tamper detection: mutate a block in memory and check verify/chain detects it!
    repo.blocks[1].data.amount = 999;
    const tamperedChain = (await (await app.request('/api/v1/verify/chain')).json()) as any;
    expect(tamperedChain.data.valid).toBe(false);
    expect(tamperedChain.data.brokenAtIndex).toBe(1);

    rmSync(tempDir, { recursive: true, force: true });
  });

  it('verifies and anchors waqf-governance-anchor-v1 bundles into compliant chain blocks', async () => {
    const progRes = await app.request('/api/v1/programs', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        name: 'Wakaf Governance Anchor Program',
        slug: 'wakaf-governance-anchor',
        type: 'WAKAF_PRODUKTIF',
      }),
    });
    expect(progRes.status).toBe(201);
    const programId = ((await progRes.json()) as any).data.id;

    const entry0Draft: WaqfGovernanceAuditEntry = {
      index: 0,
      timestamp_utc: '2026-12-10T14:00:01+00:00',
      stage: 'penerimaan',
      node: 'node-b',
      schemes: ['SKEMA-1'],
      status: 'ok',
      payload_hash: sha256('gov-stage-0'),
      prev_hash: GENESIS_PREV_HASH,
      record_hash: '',
      policy_epoch: 1,
      grant_id: 'grant-api-1',
      decision: 'allow',
    };
    entry0Draft.record_hash = computeGovernanceEntryRecordHash(entry0Draft, 'python');
    const entries = [entry0Draft];
    const subLedgerMerkleRoot = computeSubLedgerMerkleRoot(
      entries.map((e) => e.record_hash)
    );
    const baseBundle: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'> = {
      contract: 'waqf-governance-anchor-v1',
      bundle_id: 'gov-1-api',
      node_id: 'node-a',
      exported_at_utc: '2026-12-10T14:00:02+00:00',
      genesis_hash: GENESIS_PREV_HASH,
      entry_count: 1,
      head_record_hash: entry0Draft.record_hash,
      sub_ledger_merkle_root: subLedgerMerkleRoot,
      policy_snapshot: {
        policy_epoch: 1,
        updated_at_utc: '2026-12-10T14:00:00+00:00',
        frozen_stages: [],
        max_nazhir_share_ratio: 0.1,
        require_full_mdr_subsidy: true,
        block_odoo_mutations: false,
        policy_hash: sha256('gov-policy-1'),
      },
      entries,
    };
    const validBundle: WaqfGovernanceAnchorBundle = {
      ...baseBundle,
      bundle_digest: computeGovernanceBundleDigest(baseBundle),
    };

    const verifyOk = await app.request('/api/v1/governance/verify-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validBundle),
    });
    expect(verifyOk.status).toBe(200);
    expect(((await verifyOk.json()) as any).data.valid).toBe(true);

    const verifyBad = await app.request('/api/v1/governance/verify-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validBundle, bundle_digest: '0'.repeat(64) }),
    });
    expect(verifyBad.status).toBe(422);

    const unauthAnchor = await app.request('/api/v1/governance/anchor-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ programId, bundle: validBundle }),
    });
    expect(unauthAnchor.status).toBe(401);

    const anchorOk = await app.request('/api/v1/governance/anchor-bundle', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ programId, bundle: validBundle }),
    });
    expect(anchorOk.status).toBe(201);
    const anchoredJson = (await anchorOk.json()) as any;
    expect(anchoredJson.data.data.evidenceHash).toBe(validBundle.bundle_digest);
    expect(anchoredJson.data.data.source).toBe('waqf-agentic-workflow');
    expect(anchoredJson.data.data.metadata.governanceAnchor.bundle_id).toBe('gov-1-api');
    expect(anchoredJson.compliance.compliant).toBe(true);

    const chainVerify = (await (await app.request('/api/v1/verify/chain')).json()) as any;
    expect(chainVerify.data.valid).toBe(true);
    expect(chainVerify.data.totalBlocks).toBe(1);

    rmSync(tempDir, { recursive: true, force: true });
  });
});
