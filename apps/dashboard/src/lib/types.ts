export type BlockType =
  | 'INCOME'
  | 'ALLOCATION'
  | 'EXPENSE'
  | 'YIELD'
  | 'CORRECTION'
  | 'MDR_SUBSIDY'
  | 'BATCH_SETTLEMENT';

export type FundAccountType =
  | 'WAKAF_ABADI'
  | 'WAKAF_TEMPORER'
  | 'HASIL_PENGELOLAAN'
  | 'OPERASIONAL_NAZHIR'
  | 'INFAK_TALANGAN';

export interface IkrarMetadata {
  wakifName: string;
  wakifIdHash?: string;
  aiwNumber?: string;
  akadType: string;
  lksPwuCode?: string;
  declaredAt: string;
  durationMonths?: number;
}

export interface MdrIntegrityMetadata {
  grossAmount: number;
  gatewayFee: number;
  subsidyAmount: number;
  subsidySourceAccount: string;
  netPrincipalAmount: number;
}

export interface BatchSettlementMetadata {
  batchId: string;
  settlementDate: string;
  bankReference: string;
  itemCount: number;
  subLedgerMerkleRoot: string;
  totalAmount: number;
}

export interface BlockData {
  type: BlockType;
  programId: string;
  amount: number;
  currency: string;
  fundAccount?: FundAccountType;
  source?: string;
  description?: string;
  evidenceHash?: string;
  ikrar?: IkrarMetadata;
  mdrIntegrity?: MdrIntegrityMetadata;
  batchSettlement?: BatchSettlementMetadata;
  correctionOfHash?: string;
  metadata?: Record<string, unknown>;
}

export interface LedgerBlock {
  id: string;
  index: number;
  prevHash: string;
  data: BlockData;
  hash: string;
  timestamp: string;
  signature?: string | null;
  merkleRoot?: string | null;
  programId?: string | null;
  blockType?: string | null;
  fundAccount?: string | null;
}

export interface ProgramItem {
  id: string;
  name: string;
  slug: string;
  type: string;
  allocationRatio: {
    program: number;
    reinvestasi: number;
    operasional: number;
  };
  targetAmount: number | null;
  status: string;
  description: string | null;
  totals?: {
    principal: number;
    yieldAmount: number;
    disbursed: number;
    blockCount: number;
  };
}

export interface AssetItem {
  id: string;
  name: string;
  slug: string;
  category: string;
  bookValue: number;
  location: string | null;
  evidenceUrl: string | null;
  status: string;
  programId: string | null;
}

export interface AnchorRecord {
  id: string;
  merkleRoot: string;
  fromBlockIndex: number;
  toBlockIndex: number;
  blockCount: number;
  provider: string;
  externalRef: string;
  externalUrl: string | null;
  anchoredAt: string;
}

export interface FinancialSummary {
  totalBlocks: number;
  totalPrincipalAbadi: number;
  totalPrincipalTemporer: number;
  totalYield: number;
  totalDisbursed: number;
  totalOperational: number;
  totalMdrSubsidized: number;
  mdrProtectedCount: number;
  batchSettlementCount: number;
  nazhirFeeRatioPct: number;
  nazhirFeeCompliant: boolean;
  akadViolationCount: number;
}

export interface DashboardStatsResponse {
  organization: {
    orgName: string;
    orgSlug: string;
    registrationNumber: string | null;
    currency: string;
  };
  totalBlocks: number;
  totalPrograms: number;
  totalAssets: number;
  totalAssetBookValue: number;
  latestBlockIndex: number;
  latestBlockHash: string | null;
  chainValid: boolean;
  brokenAtIndex: number | null;
  merkleRoot: string;
  latestAnchor: AnchorRecord | null;
  financialSummary: FinancialSummary;
  programSummaries: ProgramItem[];
  updatedAt: string;
}

export interface MerkleProofStep {
  position: 'left' | 'right';
  hash: string;
}

export interface MerkleProof {
  blockHash: string;
  blockIndex: number;
  leaf: string;
  root: string;
  steps: MerkleProofStep[];
}

export interface BlockVerificationResponse {
  block: LedgerBlock;
  valid: boolean;
  integrity: boolean;
  prevLinkValid: boolean;
  signatureValid: boolean | null;
  merkleProof: MerkleProof | null;
  compliance: {
    compliant: boolean;
    errors: Array<{ code: string; severity: string; message: string }>;
    warnings: Array<{ code: string; severity: string; message: string }>;
  };
}

export interface ChainVerificationResponse {
  valid: boolean;
  brokenAtIndex?: number;
  reason?: string;
  totalBlocks: number;
  merkleRoot: string;
  signatureChecks: {
    hasPublicKey: boolean;
    totalSigned: number;
    validSignatures: number;
    invalidSignatureIndices: number[];
  };
  latestAnchor: AnchorRecord | null;
  anchorVerification: {
    valid: boolean;
    reason?: string;
    expectedRoot: string;
    actualRoot: string;
  } | null;
}

export interface LpjReportResponse {
  standard: string;
  version: string;
  organization: {
    orgName: string;
    orgSlug: string;
    registrationNumber: string | null;
    currency: string;
  };
  period: { from: string; to: string };
  generatedAt: string;
  integrity: {
    chainValid: boolean;
    brokenAtIndex?: number;
    totalChainBlocks: number;
    periodBlockCount: number;
    merkleRoot: string;
    latestAnchor: AnchorRecord | null;
  };
  financialPosition: {
    totalAssetBookValue: number;
    assetsByCategory: Array<{ category: string; count: number; totalBookValue: number }>;
    totalPrincipalAbadi: number;
    totalPrincipalTemporer: number;
    cumulativeNetYieldBalance: number;
  };
  activitySummary: FinancialSummary;
  cumulativeSummary: FinancialSummary;
  programs: Array<{
    programId: string;
    name: string;
    slug: string;
    type: string;
    targetAmount: number | null;
    principalReceived: number;
    yieldGenerated: number;
    allocatedToMauqufAlaih: number;
    operationalExpense: number;
    transactionCount: number;
  }>;
  compliance: {
    principalIntegrity100Pct: boolean;
    mdrProtectedTransactions: number;
    totalMdrSubsidized: number;
    nazhirFeeRatioPct: number;
    nazhirFeeCap10PctCompliant: boolean;
    maxAllowedNazhirFee: number;
    akadViolationCount: number;
    batchSettlementCount: number;
  };
  reportHash: string;
}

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
