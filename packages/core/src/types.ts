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

export type AkadType =
  | 'WAKAF_UANG_ABADI'
  | 'WAKAF_UANG_TEMPORER'
  | 'WAKAF_MELALUI_UANG'
  | 'WAKAF_ASET';

export interface IkrarMetadata {
  wakifName: string;
  wakifIdHash?: string;
  aiwNumber?: string;
  akadType: AkadType;
  lksPwuCode?: string;
  declaredAt: string;
  durationMonths?: number;
}

export interface MdrIntegrityMetadata {
  grossAmount: number;
  gatewayFee: number;
  subsidyAmount: number;
  subsidySourceAccount: 'INFAK_TALANGAN' | 'OPERASIONAL_NAZHIR';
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
  timestamp: Date | string;
  signature?: string | null;
  merkleRoot?: string | null;
}

export type ChainBreakReason =
  | 'INVALID_GENESIS_INDEX'
  | 'INVALID_GENESIS_PREV_HASH'
  | 'GENESIS_HASH_MISMATCH'
  | 'NON_CONTIGUOUS_INDEX'
  | 'PREV_HASH_MISMATCH'
  | 'HASH_MISMATCH';

export interface ChainVerification {
  valid: boolean;
  brokenAtIndex?: number;
  reason?: ChainBreakReason;
  expectedHash?: string;
  actualHash?: string;
  totalBlocks: number;
  merkleRoot: string;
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

export interface ComplianceIssue {
  code: string;
  severity: 'ERROR' | 'WARNING';
  message: string;
}

export interface ComplianceCheckResult {
  compliant: boolean;
  errors: ComplianceIssue[];
  warnings: ComplianceIssue[];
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
