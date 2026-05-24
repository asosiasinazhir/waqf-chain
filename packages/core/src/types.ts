export interface BlockData {
  type: 'INCOME' | 'ALLOCATION' | 'EXPENSE' | 'YIELD' | 'CORRECTION';
  programId: string;
  amount: number;
  currency: string;
  description?: string;
  evidenceHash?: string;
  metadata?: Record<string, unknown>;
}

export interface LedgerBlock {
  id: string;
  index: number;
  prevHash: string;
  data: BlockData;
  hash: string;
  timestamp: Date;
  signature?: string;
  merkleRoot?: string;
}

export interface ChainVerification {
  valid: boolean;
  brokenAtIndex?: number;
  expectedHash?: string;
  actualHash?: string;
  totalBlocks: number;
}
