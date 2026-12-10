import { describe, it, expect } from 'vitest';
import { GENESIS_PREV_HASH, sha256 } from './crypto.js';
import {
  computeGovernanceBundleDigest,
  computeGovernanceEntryRecordHash,
  verifyGovernanceAnchorBundle,
  type WaqfGovernanceAnchorBundle,
  type WaqfGovernanceAuditEntry,
  type WaqfGovernancePolicySnapshot,
} from './governance.js';
import { computeSubLedgerMerkleRoot } from './merkle.js';

function makeValidBundle(
  overrides: Partial<WaqfGovernanceAnchorBundle> = {}
): WaqfGovernanceAnchorBundle {
  const snapshot: WaqfGovernancePolicySnapshot = {
    policy_epoch: 2,
    updated_at_utc: '2026-12-10T14:00:00+00:00',
    frozen_stages: ['penyaluran'],
    max_nazhir_share_ratio: 0.1,
    require_full_mdr_subsidy: true,
    block_odoo_mutations: true,
    policy_hash: sha256('policy-epoch-2'),
  };

  const drafts: Array<Omit<WaqfGovernanceAuditEntry, 'prev_hash' | 'record_hash'>> = [
    {
      index: 0,
      timestamp_utc: '2026-12-10T14:00:01+00:00',
      stage: 'penerimaan',
      node: 'node-b',
      schemes: ['SKEMA-1'],
      status: 'ok',
      payload_hash: sha256('stage-penerimaan'),
      policy_epoch: 1,
      grant_id: 'grant-001',
      decision: 'allow',
    },
    {
      index: 1,
      timestamp_utc: '2026-12-10T14:00:02+00:00',
      stage: 'penyaluran',
      node: 'node-d',
      schemes: ['SKEMA-4'],
      status: 'denied',
      payload_hash: sha256('stage-penyaluran-blocked'),
      policy_epoch: 2,
      grant_id: 'grant-001',
      decision: 'stale_auth',
    },
  ];

  const entries: WaqfGovernanceAuditEntry[] = [];
  let prevHash = GENESIS_PREV_HASH;
  for (const draft of drafts) {
    const partial: WaqfGovernanceAuditEntry = {
      ...draft,
      prev_hash: prevHash,
      record_hash: '',
    };
    partial.record_hash = computeGovernanceEntryRecordHash(partial, 'python');
    entries.push(partial);
    prevHash = partial.record_hash;
  }

  const headRecordHash = entries[entries.length - 1].record_hash;
  const subLedgerMerkleRoot = computeSubLedgerMerkleRoot(
    entries.map((e) => e.record_hash)
  );
  const base: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'> = {
    contract: 'waqf-governance-anchor-v1',
    bundle_id: `gov-2-${headRecordHash.slice(0, 8)}`,
    node_id: 'node-a',
    exported_at_utc: '2026-12-10T14:00:05+00:00',
    genesis_hash: GENESIS_PREV_HASH,
    entry_count: entries.length,
    head_record_hash: headRecordHash,
    sub_ledger_merkle_root: subLedgerMerkleRoot,
    policy_snapshot: snapshot,
    entries,
    ...overrides,
  };

  return {
    ...base,
    bundle_digest:
      overrides.bundle_digest ?? computeGovernanceBundleDigest(base),
  };
}

describe('waqf-governance-anchor-v1 verifier & shared Merkle parity', () => {
  it('matches all 5 shared sorted-pair promote-odd SHA-256 Merkle vectors', () => {
    const expected: Record<number, string> = {
      0: '2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d',
      1: '0297e5cfd9bd9c73a9935e749ae749d131ad3c5e0163bd562d3dc5d083b12fbc',
      2: '32b096fec2755d219e635723e83fa9a289e822236559004eeaa6754dc02b5825',
      3: 'e81e0b7d6a89f32e8b27c0353a05991aefd0b9a9422d259920aebde38790b29a',
      5: '37bca5d6654f9fe1c73f1ce4b00743ed39dc6d9268c2503b10813b9423467a96',
    };

    for (const [nStr, expRoot] of Object.entries(expected)) {
      const n = Number(nStr);
      const hashes = Array.from({ length: n }, (_, i) => sha256(`rec-${i}`));
      expect(computeSubLedgerMerkleRoot(hashes)).toBe(expRoot);
    }
  });

  it('verifies a valid Python-canonical governance anchor bundle and empty bundles', () => {
    const bundle = makeValidBundle();
    const res = verifyGovernanceAnchorBundle(bundle);
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
    expect(res.entryCount).toBe(2);
    expect(res.policyEpoch).toBe(2);

    const emptyBase: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'> = {
      contract: 'waqf-governance-anchor-v1',
      bundle_id: 'gov-1-empty',
      node_id: 'node-a',
      exported_at_utc: '2026-12-10T14:00:00+00:00',
      genesis_hash: GENESIS_PREV_HASH,
      entry_count: 0,
      head_record_hash: GENESIS_PREV_HASH,
      sub_ledger_merkle_root: computeSubLedgerMerkleRoot([]),
      policy_snapshot: {
        policy_epoch: 1,
        updated_at_utc: '2026-12-10T14:00:00+00:00',
        frozen_stages: [],
        max_nazhir_share_ratio: 0.1,
        require_full_mdr_subsidy: true,
        block_odoo_mutations: false,
        policy_hash: sha256('policy-epoch-1'),
      },
      entries: [],
    };
    const emptyRes = verifyGovernanceAnchorBundle({
      ...emptyBase,
      bundle_digest: computeGovernanceBundleDigest(emptyBase),
    });
    expect(emptyRes.valid).toBe(true);
  });

  it('rejects tampered entries, Merkle mismatches, digest mismatches, and Sharia policy violations', () => {
    const valid = makeValidBundle();

    const tamperedEntry = makeValidBundle();
    tamperedEntry.entries[0] = {
      ...tamperedEntry.entries[0],
      node: 'node-tampered',
    };
    expect(
      verifyGovernanceAnchorBundle(tamperedEntry).errors.map((e) => e.code)
    ).toContain('ENTRY_RECORD_HASH_MISMATCH');

    const badMerkle = makeValidBundle({
      sub_ledger_merkle_root: 'f'.repeat(64),
    });
    expect(
      verifyGovernanceAnchorBundle(badMerkle).errors.map((e) => e.code)
    ).toContain('SUB_LEDGER_MERKLE_MISMATCH');

    const badDigest = makeValidBundle({
      bundle_digest: 'e'.repeat(64),
    });
    expect(
      verifyGovernanceAnchorBundle(badDigest).errors.map((e) => e.code)
    ).toContain('BUNDLE_DIGEST_MISMATCH');

    const badNazhir = makeValidBundle({
      policy_snapshot: {
        ...valid.policy_snapshot,
        max_nazhir_share_ratio: 0.15,
      },
    });
    expect(
      verifyGovernanceAnchorBundle(badNazhir).errors.map((e) => e.code)
    ).toContain('NAZHIR_SHARE_RATIO_EXCEEDED');

    const badMdr = makeValidBundle({
      policy_snapshot: {
        ...valid.policy_snapshot,
        require_full_mdr_subsidy: false,
      },
    });
    expect(
      verifyGovernanceAnchorBundle(badMdr).errors.map((e) => e.code)
    ).toContain('MDR_SUBSIDY_NOT_REQUIRED');

    // Frozen stage with status='ok' or 'completed' at matching policy_epoch must fail
    for (const badStatus of ['ok', 'completed']) {
      const badFrozenBase = makeValidBundle();
      badFrozenBase.entries[1] = {
        ...badFrozenBase.entries[1],
        status: badStatus,
      };
      badFrozenBase.entries[1].record_hash = computeGovernanceEntryRecordHash(
        badFrozenBase.entries[1],
        'python'
      );
      badFrozenBase.head_record_hash = badFrozenBase.entries[1].record_hash;
      badFrozenBase.sub_ledger_merkle_root = computeSubLedgerMerkleRoot(
        badFrozenBase.entries.map((e) => e.record_hash)
      );
      badFrozenBase.bundle_digest = computeGovernanceBundleDigest(badFrozenBase);
      expect(
        verifyGovernanceAnchorBundle(badFrozenBase).errors.map((e) => e.code)
      ).toContain('FROZEN_STAGE_EXECUTION_VIOLATION');
    }
  });
});
