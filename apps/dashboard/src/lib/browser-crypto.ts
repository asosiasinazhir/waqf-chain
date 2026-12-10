import type {
  BlockData,
  GovernanceVerificationIssue,
  GovernanceVerificationResult,
  MerkleProof,
  WaqfGovernanceAnchorBundle,
  WaqfGovernanceAuditEntry,
  WaqfGovernancePolicySnapshot,
} from './types';

export type {
  GovernanceVerificationIssue,
  GovernanceVerificationResult,
  WaqfGovernanceAnchorBundle,
  WaqfGovernanceAuditEntry,
  WaqfGovernancePolicySnapshot,
};

export const GOVERNANCE_CONTRACT = 'waqf-governance-anchor-v1';
export const GOVERNANCE_GENESIS_HASH = '0'.repeat(64);
export const GOVERNANCE_MAX_NAZHIR_SHARE_RATIO = 0.1;
const HEX_64_REGEX = /^[0-9a-f]{64}$/i;
const FLOAT_EPSILON = 1e-9;

function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => normalizeValue(item));
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(rec).sort()) {
      const prop = rec[key];
      if (prop !== undefined) {
        sorted[key] = normalizeValue(prop);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalizeBrowser(value: unknown): string {
  return JSON.stringify(normalizeValue(value));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.toLowerCase();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const res = new Uint8Array(a.length + b.length);
  res.set(a, 0);
  res.set(b, a.length);
  return res;
}

export async function sha256Bytes(input: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto API tidak tersedia di lingkungan ini.');
  }
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBytes = await sha256Bytes(encoded);
  return bytesToHex(hashBytes);
}

export async function computeBlockHashBrowser(
  index: number,
  prevHash: string,
  data: BlockData,
  timestamp: string
): Promise<string> {
  const iso = new Date(timestamp).toISOString();
  const payload = canonicalizeBrowser({
    index,
    prevHash,
    data,
    timestamp: iso,
  });
  return sha256Hex(payload);
}

export async function verifyMerkleProofBrowser(proof: MerkleProof): Promise<{
  valid: boolean;
  recomputedLeaf: string;
  recomputedRoot: string;
}> {
  const recomputedLeaf = await sha256Hex(proof.blockHash);
  if (recomputedLeaf !== proof.leaf.toLowerCase()) {
    return {
      valid: false,
      recomputedLeaf,
      recomputedRoot: '',
    };
  }

  let acc = hexToBytes(recomputedLeaf);
  for (const step of proof.steps) {
    const sibling = hexToBytes(step.hash);
    const pair = compareBytes(acc, sibling) <= 0 ? concatBytes(acc, sibling) : concatBytes(sibling, acc);
    acc = await sha256Bytes(pair);
  }

  const recomputedRoot = bytesToHex(acc);
  return {
    valid: recomputedRoot === proof.root.toLowerCase(),
    recomputedLeaf,
    recomputedRoot,
  };
}

/**
 * Serialize JSON matching Python's default ``json.dumps(..., sort_keys=True, ensure_ascii=False)``
 * separators (``", "`` and ``": "``) so ``AuditEntry.record_hash`` matches ``packages/core/src/governance.ts``.
 */
export function pythonDefaultCanonicalJsonBrowser(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'null';
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => pythonDefaultCanonicalJsonBrowser(item)).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const parts = keys
      .filter((k) => record[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}: ${pythonDefaultCanonicalJsonBrowser(record[k])}`);
    return `{${parts.join(', ')}}`;
  }
  return JSON.stringify(String(value));
}

export async function computeSubLedgerMerkleRootBrowser(itemHashes: string[]): Promise<string> {
  if (itemHashes.length === 0) {
    return sha256Hex('empty');
  }

  const encoder = new TextEncoder();
  let level: Uint8Array[] = await Promise.all(
    itemHashes.map((h) =>
      HEX_64_REGEX.test(h) ? Promise.resolve(hexToBytes(h)) : sha256Bytes(encoder.encode(h))
    )
  );

  if (level.length === 1) {
    return bytesToHex(level[0]);
  }

  while (level.length > 1) {
    const nextLevel: Uint8Array[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 === level.length) {
        nextLevel.push(level[i]);
      } else {
        const left = level[i];
        const right = level[i + 1];
        const pair =
          compareBytes(left, right) <= 0 ? concatBytes(left, right) : concatBytes(right, left);
        nextLevel.push(await sha256Bytes(pair));
      }
    }
    level = nextLevel;
  }

  return bytesToHex(level[0]);
}

export function buildGovernanceAuditEntryBodyBrowser(
  entry: WaqfGovernanceAuditEntry
): Record<string, unknown> {
  return {
    decision: entry.decision ?? null,
    grant_id: entry.grant_id ?? null,
    index: entry.index,
    node: entry.node,
    payload_hash: entry.payload_hash,
    policy_epoch: entry.policy_epoch ?? null,
    prev_hash: entry.prev_hash,
    schemes: entry.schemes,
    stage: entry.stage,
    status: entry.status,
    timestamp_utc: entry.timestamp_utc,
  };
}

export async function computeGovernanceEntryRecordHashBrowser(
  entry: WaqfGovernanceAuditEntry,
  mode: 'python' | 'compact' = 'python'
): Promise<string> {
  const body = buildGovernanceAuditEntryBodyBrowser(entry);
  return sha256Hex(
    mode === 'python' ? pythonDefaultCanonicalJsonBrowser(body) : canonicalizeBrowser(body)
  );
}

export async function computeGovernanceBundleDigestBrowser(
  bundle: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'>
): Promise<string> {
  return sha256Hex(
    canonicalizeBrowser({
      bundle_id: bundle.bundle_id,
      contract: bundle.contract,
      entry_count: bundle.entry_count,
      genesis_hash: bundle.genesis_hash,
      head_record_hash: bundle.head_record_hash,
      node_id: bundle.node_id,
      policy_epoch: bundle.policy_snapshot.policy_epoch,
      policy_hash: bundle.policy_snapshot.policy_hash,
      sub_ledger_merkle_root: bundle.sub_ledger_merkle_root,
    })
  );
}

export async function verifyGovernanceBundleBrowser(
  bundle: WaqfGovernanceAnchorBundle
): Promise<GovernanceVerificationResult> {
  const errors: GovernanceVerificationIssue[] = [];
  const entries = Array.isArray(bundle?.entries) ? bundle.entries : [];
  const snap = bundle?.policy_snapshot;

  if (!bundle || typeof bundle !== 'object') {
    return {
      valid: false,
      bundleId: '',
      nodeId: '',
      policyEpoch: 0,
      entryCount: 0,
      headRecordHash: '',
      subLedgerMerkleRoot: await computeSubLedgerMerkleRootBrowser([]),
      bundleDigest: '',
      errors: [
        {
          code: 'INVALID_CONTRACT',
          message: 'Payload bundle harus berupa objek JSON waqf-governance-anchor-v1.',
        },
      ],
    };
  }

  if (bundle.contract !== GOVERNANCE_CONTRACT) {
    errors.push({
      code: 'INVALID_CONTRACT',
      message: `Expected contract '${GOVERNANCE_CONTRACT}', got '${String(bundle.contract)}'.`,
    });
  }

  if (!bundle.bundle_id?.trim()) {
    errors.push({
      code: 'MISSING_BUNDLE_ID',
      message: 'bundle_id must be a non-empty string.',
    });
  }

  if (!bundle.node_id?.trim()) {
    errors.push({
      code: 'MISSING_NODE_ID',
      message: 'node_id must be a non-empty string.',
    });
  }

  const genesisLower = (bundle.genesis_hash || '').toLowerCase();
  if (!HEX_64_REGEX.test(genesisLower) || genesisLower !== GOVERNANCE_GENESIS_HASH) {
    errors.push({
      code: 'INVALID_GENESIS_HASH',
      message: `genesis_hash must equal ${GOVERNANCE_GENESIS_HASH}.`,
    });
  }

  if (!Number.isInteger(bundle.entry_count) || bundle.entry_count !== entries.length) {
    errors.push({
      code: 'ENTRY_COUNT_MISMATCH',
      message: `entry_count (${bundle.entry_count}) does not match entries length (${entries.length}).`,
    });
  }

  if (!snap || !Number.isInteger(snap.policy_epoch) || snap.policy_epoch < 1) {
    errors.push({
      code: 'INVALID_POLICY_EPOCH',
      message: 'policy_snapshot.policy_epoch must be an integer >= 1.',
    });
  }

  if (!snap || !HEX_64_REGEX.test(snap.policy_hash || '')) {
    errors.push({
      code: 'INVALID_POLICY_HASH',
      message: 'policy_snapshot.policy_hash must be a valid 64-char SHA-256 hex digest.',
    });
  }

  if (
    !snap ||
    !Number.isFinite(snap.max_nazhir_share_ratio) ||
    snap.max_nazhir_share_ratio < 0 ||
    snap.max_nazhir_share_ratio > GOVERNANCE_MAX_NAZHIR_SHARE_RATIO + FLOAT_EPSILON
  ) {
    errors.push({
      code: 'NAZHIR_SHARE_RATIO_EXCEEDED',
      message: 'policy_snapshot.max_nazhir_share_ratio must be within [0, 0.10].',
    });
  }

  if (!snap || snap.require_full_mdr_subsidy !== true) {
    errors.push({
      code: 'MDR_SUBSIDY_NOT_REQUIRED',
      message: 'policy_snapshot.require_full_mdr_subsidy must be true.',
    });
  }

  const frozenStages = new Set(
    (snap?.frozen_stages ?? []).map((stage) => String(stage).trim().toLowerCase()).filter(Boolean)
  );

  let expectedPrev = genesisLower || GOVERNANCE_GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || typeof entry !== 'object') {
      errors.push({
        code: 'INVALID_ENTRY_HASH',
        entryIndex: i,
        message: `Entry #${i} must be an object.`,
      });
      expectedPrev = '';
      continue;
    }

    if (entry.index !== i) {
      errors.push({
        code: 'NON_SEQUENTIAL_ENTRY_INDEX',
        entryIndex: i,
        message: `Entry at position ${i} has non-sequential index ${entry.index}.`,
      });
    }

    if (
      !HEX_64_REGEX.test(entry.payload_hash || '') ||
      !HEX_64_REGEX.test(entry.prev_hash || '') ||
      !HEX_64_REGEX.test(entry.record_hash || '')
    ) {
      errors.push({
        code: 'INVALID_ENTRY_HASH',
        entryIndex: i,
        message: `Entry #${i} has malformed 64-char hex hash field(s).`,
      });
    } else {
      if (entry.prev_hash.toLowerCase() !== expectedPrev) {
        errors.push({
          code: 'ENTRY_PREV_HASH_MISMATCH',
          entryIndex: i,
          message: `Entry #${i} prev_hash mismatch (expected ${expectedPrev}).`,
        });
      }

      const pyRecordHash = await computeGovernanceEntryRecordHashBrowser(entry, 'python');
      const compactRecordHash = await computeGovernanceEntryRecordHashBrowser(entry, 'compact');
      const actualRecordHash = entry.record_hash.toLowerCase();
      if (actualRecordHash !== pyRecordHash && actualRecordHash !== compactRecordHash) {
        errors.push({
          code: 'ENTRY_RECORD_HASH_MISMATCH',
          entryIndex: i,
          message: `Entry #${i} record_hash failed cryptographic verification.`,
        });
      }
    }

    const statusLower = String(entry.status || '').trim().toLowerCase();
    if (
      snap &&
      entry.policy_epoch === snap.policy_epoch &&
      frozenStages.has(String(entry.stage || '').trim().toLowerCase()) &&
      (statusLower === 'ok' || statusLower === 'completed')
    ) {
      errors.push({
        code: 'FROZEN_STAGE_EXECUTION_VIOLATION',
        entryIndex: i,
        message: `Entry #${i} recorded status '${entry.status}' on frozen stage '${entry.stage}' at policy_epoch ${snap.policy_epoch}.`,
      });
    }

    expectedPrev = (entry.record_hash || '').toLowerCase();
  }

  const expectedHead =
    entries.length > 0 ? String(entries[entries.length - 1]?.record_hash || '').toLowerCase() : genesisLower;
  if (!HEX_64_REGEX.test(bundle.head_record_hash || '')) {
    errors.push({
      code: 'INVALID_HEAD_RECORD_HASH',
      message: 'head_record_hash must be a valid 64-char SHA-256 hex digest.',
    });
  } else if (bundle.head_record_hash.toLowerCase() !== expectedHead) {
    errors.push({
      code: 'HEAD_RECORD_HASH_MISMATCH',
      message: `head_record_hash (${bundle.head_record_hash}) does not match chain tail (${expectedHead}).`,
    });
  }

  const expectedMerkle = await computeSubLedgerMerkleRootBrowser(
    entries.map((entry) => String(entry?.record_hash || '').toLowerCase())
  );
  if (
    !HEX_64_REGEX.test(bundle.sub_ledger_merkle_root || '') ||
    bundle.sub_ledger_merkle_root.toLowerCase() !== expectedMerkle
  ) {
    errors.push({
      code: 'SUB_LEDGER_MERKLE_MISMATCH',
      message: `sub_ledger_merkle_root mismatch (expected ${expectedMerkle}).`,
    });
  }

  if (snap) {
    const expectedDigest = await computeGovernanceBundleDigestBrowser(bundle);
    if (
      !HEX_64_REGEX.test(bundle.bundle_digest || '') ||
      bundle.bundle_digest.toLowerCase() !== expectedDigest
    ) {
      errors.push({
        code: 'BUNDLE_DIGEST_MISMATCH',
        message: `bundle_digest mismatch (expected ${expectedDigest}).`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    bundleId: bundle.bundle_id || '',
    nodeId: bundle.node_id || '',
    policyEpoch: snap?.policy_epoch ?? 0,
    entryCount: entries.length,
    headRecordHash: (bundle.head_record_hash || '').toLowerCase(),
    subLedgerMerkleRoot: expectedMerkle,
    bundleDigest: (bundle.bundle_digest || '').toLowerCase(),
    errors,
  };
}

export async function buildSampleGovernanceBundleBrowser(): Promise<WaqfGovernanceAnchorBundle> {
  const policyCore = {
    block_odoo_mutations: true,
    frozen_stages: ['disbursement_batch', 'odoo_sync'],
    max_nazhir_share_ratio: 0.1,
    policy_epoch: 2,
    require_full_mdr_subsidy: true,
    updated_at_utc: '2026-12-10T06:00:00Z',
  };
  const policyHash = await sha256Hex(pythonDefaultCanonicalJsonBrowser(policyCore));
  const policy_snapshot: WaqfGovernancePolicySnapshot = {
    ...policyCore,
    policy_hash: policyHash,
  };

  const seeds: Array<{
    stage: string;
    node: string;
    schemes: string[];
    status: string;
    grant_id: string | null;
    decision: string | null;
    timestamp_utc: string;
  }> = [
    {
      stage: 'aiw_intake',
      node: 'node_a_wakif_gateway',
      schemes: ['wakaf_uang', 'wakaf_produktif'],
      status: 'ok',
      grant_id: 'GRANT-ANI-2026-EP2-001',
      decision: 'ALLOW_EP2_INTAKE',
      timestamp_utc: '2026-12-10T06:01:12Z',
    },
    {
      stage: 'disbursement_batch',
      node: 'node_d_treasury_pep',
      schemes: ['wakaf_uang'],
      status: 'blocked',
      grant_id: null,
      decision: 'DENY_FROZEN_STAGE_EP2',
      timestamp_utc: '2026-12-10T06:03:45Z',
    },
    {
      stage: 'merkle_anchor',
      node: 'node_f_waqfchain_anchor',
      schemes: ['wakaf_uang', 'wakaf_produktif'],
      status: 'ok',
      grant_id: 'GRANT-ANI-2026-EP2-002',
      decision: 'ANCHORED_PSAK112',
      timestamp_utc: '2026-12-10T06:05:30Z',
    },
  ];

  const entries: WaqfGovernanceAuditEntry[] = [];
  let prevHash = GOVERNANCE_GENESIS_HASH;
  for (let i = 0; i < seeds.length; i++) {
    const seed = seeds[i];
    const payloadHash = await sha256Hex(
      pythonDefaultCanonicalJsonBrowser({
        decision: seed.decision,
        grant_id: seed.grant_id,
        nazhir_share_ratio: 0.085,
        mdr_subsidy_covered: true,
        sroi_reference: '1:4.11',
        stage: seed.stage,
        timestamp_utc: seed.timestamp_utc,
      })
    );
    const entryBase: WaqfGovernanceAuditEntry = {
      index: i,
      timestamp_utc: seed.timestamp_utc,
      stage: seed.stage,
      node: seed.node,
      schemes: seed.schemes,
      status: seed.status,
      payload_hash: payloadHash,
      prev_hash: prevHash,
      record_hash: '',
      policy_epoch: 2,
      grant_id: seed.grant_id,
      decision: seed.decision,
    };
    const recordHash = await computeGovernanceEntryRecordHashBrowser(entryBase, 'python');
    entryBase.record_hash = recordHash;
    entries.push(entryBase);
    prevHash = recordHash;
  }

  const headRecordHash = entries[entries.length - 1].record_hash;
  const subLedgerMerkleRoot = await computeSubLedgerMerkleRootBrowser(
    entries.map((entry) => entry.record_hash)
  );
  const unsignedBundle: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'> = {
    contract: GOVERNANCE_CONTRACT,
    bundle_id: 'gov-ani-bekasi-ep2-demo-001',
    node_id: 'NODE-ANI-BEKASI-01',
    exported_at_utc: '2026-12-10T06:06:00Z',
    genesis_hash: GOVERNANCE_GENESIS_HASH,
    entry_count: entries.length,
    head_record_hash: headRecordHash,
    sub_ledger_merkle_root: subLedgerMerkleRoot,
    policy_snapshot,
    entries,
  };
  const bundleDigest = await computeGovernanceBundleDigestBrowser(unsignedBundle);

  return {
    ...unsignedBundle,
    bundle_digest: bundleDigest,
  };
}
