import type { FinancialSummary, LedgerBlock } from '@waqf/core';

export interface LpjPeriod {
  from: string;
  to: string;
}

export interface LpjProgramInput {
  id: string;
  name: string;
  slug: string;
  type: string;
  targetAmount?: number | null;
  status: string;
}

export interface LpjAssetInput {
  id: string;
  name: string;
  category: string;
  bookValue: number;
  status: string;
  location?: string | null;
  programId?: string | null;
}

export interface LpjAnchorRef {
  provider: string;
  merkleRoot: string;
  externalRef: string;
  externalUrl?: string | null;
  anchoredAt: string;
}

export interface LpjInput {
  orgName: string;
  orgSlug: string;
  registrationNumber?: string | null;
  currency: string;
  period: LpjPeriod;
  blocks: LedgerBlock[];
  programs: LpjProgramInput[];
  assets: LpjAssetInput[];
  latestAnchor?: LpjAnchorRef | null;
  generatedAt?: Date;
}

export interface AssetCategorySummary {
  category: string;
  count: number;
  totalBookValue: number;
}

export interface ProgramLpjSummary {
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
}

export interface LpjReport {
  standard: 'PSAK 112 & BWI';
  version: '1.0';
  organization: {
    orgName: string;
    orgSlug: string;
    registrationNumber: string | null;
    currency: string;
  };
  period: LpjPeriod;
  generatedAt: string;
  integrity: {
    chainValid: boolean;
    brokenAtIndex?: number;
    totalChainBlocks: number;
    periodBlockCount: number;
    merkleRoot: string;
    latestAnchor: LpjAnchorRef | null;
  };
  financialPosition: {
    totalAssetBookValue: number;
    assetsByCategory: AssetCategorySummary[];
    totalPrincipalAbadi: number;
    totalPrincipalTemporer: number;
    cumulativeNetYieldBalance: number;
  };
  activitySummary: FinancialSummary;
  cumulativeSummary: FinancialSummary;
  programs: ProgramLpjSummary[];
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
