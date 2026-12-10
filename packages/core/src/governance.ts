import { canonicalize } from './canonical.js';
import { GENESIS_PREV_HASH, sha256 } from './crypto.js';
import { computeSubLedgerMerkleRoot } from './merkle.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/i;
const MAX_NAZHIR_SHARE_RATIO = 0.1;
const FLOAT_EPSILON = 1e-9;

export interface WaqfGovernancePolicySnapshot {
  policy_epoch: number;
  updated_at_utc: string;
  frozen_stages: string[];
  max_nazhir_share_ratio: number;
  require_full_mdr_subsidy: boolean;
  block_odoo_mutations: boolean;
  policy_hash: string;
}

export interface WaqfGovernanceAuditEntry {
  index: number;
  timestamp_utc: string;
  stage: string;
  node: string;
  schemes: string[];
  status: string;
  payload_hash: string;
  prev_hash: string;
  record_hash: string;
  policy_epoch?: number | null;
  grant_id?: string | null;
  decision?: string | null;
}

export interface WaqfGovernanceAnchorBundle {
  contract: string;
  bundle_id: string;
  node_id: string;
  exported_at_utc: string;
  genesis_hash: string;
  entry_count: number;
  head_record_hash: string;
  sub_ledger_merkle_root: string;
  policy_snapshot: WaqfGovernancePolicySnapshot;
  entries: WaqfGovernanceAuditEntry[];
  bundle_digest: string;
}

export interface GovernanceVerificationIssue {
  code: string;
  message: string;
  entryIndex?: number;
}

export interface GovernanceVerificationResult {
  valid: boolean;
  bundleId: string;
  nodeId: string;
  policyEpoch: number;
  entryCount: number;
  headRecordHash: string;
  subLedgerMerkleRoot: string;
  bundleDigest: string;
  errors: GovernanceVerificationIssue[];
}

/**
 * Serialize JSON matching Python's default ``json.dumps(..., sort_keys=True, ensure_ascii=False)``
 * separators (``", "`` and ``": "``) so ``AuditEntry.record_hash`` matches Python's ``AuditChain``.
 */
export function pythonDefaultCanonicalJson(value: unknown): string {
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
  if (Array.isArray(value)) {
    return `[${value.map((item) => pythonDefaultCanonicalJson(item)).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const parts = keys
      .filter((k) => record[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}: ${pythonDefaultCanonicalJson(record[k])}`);
    return `{${parts.join(', ')}}`;
  }
  return JSON.stringify(String(value));
}

export function buildGovernanceAuditEntryBody(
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

export function computeGovernanceEntryRecordHash(
  entry: WaqfGovernanceAuditEntry,
  mode: 'python' | 'compact' = 'python'
): string {
  const body = buildGovernanceAuditEntryBody(entry);
  return sha256(mode === 'python' ? pythonDefaultCanonicalJson(body) : canonicalize(body));
}

export function computeGovernanceBundleDigest(
  bundle: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'>
): string {
  return sha256(
    canonicalize({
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

export function verifyGovernanceAnchorBundle(
  bundle: WaqfGovernanceAnchorBundle
): GovernanceVerificationResult {
  const errors: GovernanceVerificationIssue[] = [];
  const entries = Array.isArray(bundle.entries) ? bundle.entries : [];
  const snap = bundle.policy_snapshot;

  if (bundle.contract !== 'waqf-governance-anchor-v1') {
    errors.push({
      code: 'INVALID_CONTRACT',
      message: `Expected contract 'waqf-governance-anchor-v1', got '${String(bundle.contract)}'.`,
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
  if (!HEX_64_REGEX.test(genesisLower) || genesisLower !== GENESIS_PREV_HASH) {
    errors.push({
      code: 'INVALID_GENESIS_HASH',
      message: `genesis_hash must equal ${GENESIS_PREV_HASH}.`,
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
    snap.max_nazhir_share_ratio > MAX_NAZHIR_SHARE_RATIO + FLOAT_EPSILON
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

  let expectedPrev = genesisLower || GENESIS_PREV_HASH;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];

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

      const pyRecordHash = computeGovernanceEntryRecordHash(entry, 'python');
      const compactRecordHash = computeGovernanceEntryRecordHash(entry, 'compact');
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
        message: `Entry #${i} recorded status 'ok' on frozen stage '${entry.stage}' at policy_epoch ${snap.policy_epoch}.`,
      });
    }

    expectedPrev = (entry.record_hash || '').toLowerCase();
  }

  const expectedHead =
    entries.length > 0 ? entries[entries.length - 1].record_hash.toLowerCase() : genesisLower;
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

  const expectedMerkle = computeSubLedgerMerkleRoot(
    entries.map((entry) => entry.record_hash.toLowerCase())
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
    const expectedDigest = computeGovernanceBundleDigest(bundle);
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
    bundleId: bundle.bundle_id,
    nodeId: bundle.node_id,
    policyEpoch: snap?.policy_epoch ?? 0,
    entryCount: entries.length,
    headRecordHash: (bundle.head_record_hash || '').toLowerCase(),
    subLedgerMerkleRoot: expectedMerkle,
    bundleDigest: (bundle.bundle_digest || '').toLowerCase(),
    errors,
  };
}
