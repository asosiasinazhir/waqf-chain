import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  GENESIS_PREV_HASH,
  computeGovernanceBundleDigest,
  computeGovernanceEntryRecordHash,
  computeSubLedgerMerkleRoot,
  sha256,
  type WaqfGovernanceAnchorBundle,
  type WaqfGovernanceAuditEntry,
} from '@waqf/core';
import {
  buildBlockDataFromOptions,
  createCliProgram,
  verifyGovernanceFile,
} from './program.js';

describe('@waqf/cli', () => {
  it('registers all expected commands', () => {
    const cli = createCliProgram();
    const names = cli.commands.map((c) => c.name());
    expect(names).toEqual(
      expect.arrayContaining([
        'init',
        'program',
        'asset',
        'record',
        'verify',
        'verify-governance',
        'anchor',
        'lpj',
        'status',
      ])
    );

    const progSub = cli.commands
      .find((c) => c.name() === 'program')
      ?.commands.map((c) => c.name());
    expect(progSub).toEqual(expect.arrayContaining(['create', 'list']));

    const assetSub = cli.commands
      .find((c) => c.name() === 'asset')
      ?.commands.map((c) => c.name());
    expect(assetSub).toEqual(expect.arrayContaining(['add', 'list']));
  });

  it('parses CLI record options into compliant BlockData', () => {
    const blockData = buildBlockDataFromOptions('prog-123', {
      program: 'wakaf-agro',
      amount: '10000000',
      type: 'INCOME',
      fundAccount: 'WAKAF_ABADI',
      wakif: 'H. Yusuf',
      aiw: 'AIW-2026-01',
      akad: 'WAKAF_UANG_ABADI',
      gross: '10000000',
      mdrFee: '50000',
      subsidy: '50000',
    });

    expect(blockData.programId).toBe('prog-123');
    expect(blockData.amount).toBe(10_000_000);
    expect(blockData.ikrar?.wakifName).toBe('H. Yusuf');
    expect(blockData.ikrar?.aiwNumber).toBe('AIW-2026-01');
    expect(blockData.mdrIntegrity?.netPrincipalAmount).toBe(10_000_000);
    expect(blockData.mdrIntegrity?.subsidyAmount).toBe(50_000);
  });

  it('rejects non-numeric amount', () => {
    expect(() =>
      buildBlockDataFromOptions('prog-123', {
        program: 'prog-123',
        amount: 'not-a-number',
        type: 'INCOME',
      })
    ).toThrow(/tidak valid/);
  });

  it('verifies valid and tampered governance anchor bundle JSON files via CLI helper', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'waqf-cli-gov-'));
    try {
      const entry0: WaqfGovernanceAuditEntry = {
        index: 0,
        timestamp_utc: '2026-12-10T14:00:01+00:00',
        stage: 'penerimaan',
        node: 'node-b',
        schemes: ['SKEMA-1'],
        status: 'ok',
        payload_hash: sha256('cli-stage-0'),
        prev_hash: GENESIS_PREV_HASH,
        record_hash: '',
        policy_epoch: 1,
        grant_id: 'grant-cli-1',
        decision: 'allow',
      };
      entry0.record_hash = computeGovernanceEntryRecordHash(entry0, 'python');
      const entries = [entry0];
      const baseBundle: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'> = {
        contract: 'waqf-governance-anchor-v1',
        bundle_id: 'gov-1-cli',
        node_id: 'node-a',
        exported_at_utc: '2026-12-10T14:00:02+00:00',
        genesis_hash: GENESIS_PREV_HASH,
        entry_count: 1,
        head_record_hash: entry0.record_hash,
        sub_ledger_merkle_root: computeSubLedgerMerkleRoot(
          entries.map((e) => e.record_hash)
        ),
        policy_snapshot: {
          policy_epoch: 1,
          updated_at_utc: '2026-12-10T14:00:00+00:00',
          frozen_stages: [],
          max_nazhir_share_ratio: 0.1,
          require_full_mdr_subsidy: true,
          block_odoo_mutations: false,
          policy_hash: sha256('cli-policy-1'),
        },
        entries,
      };
      const validBundle: WaqfGovernanceAnchorBundle = {
        ...baseBundle,
        bundle_digest: computeGovernanceBundleDigest(baseBundle),
      };

      const okPath = join(dir, 'valid-bundle.json');
      writeFileSync(okPath, JSON.stringify(validBundle, null, 2), 'utf8');
      const okRes = await verifyGovernanceFile(okPath);
      expect(okRes.valid).toBe(true);
      expect(okRes.entryCount).toBe(1);

      const badPath = join(dir, 'bad-bundle.json');
      writeFileSync(
        badPath,
        JSON.stringify({ ...validBundle, bundle_digest: 'f'.repeat(64) }, null, 2),
        'utf8'
      );
      const badRes = await verifyGovernanceFile(badPath);
      expect(badRes.valid).toBe(false);
      expect(badRes.errors.map((e) => e.code)).toContain('BUNDLE_DIGEST_MISMATCH');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
