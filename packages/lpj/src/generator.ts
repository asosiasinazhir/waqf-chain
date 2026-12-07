import {
  canonicalize,
  checkNazhirFeeCompliance,
  computeFinancialSummary,
  sha256,
  verifyChain,
} from '@waqf/core';
import type {
  AssetCategorySummary,
  LpjInput,
  LpjReport,
  ProgramLpjSummary,
} from './types.js';

function parseStartDate(input: string): Date {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(input)
    ? `${input}T00:00:00.000Z`
    : input;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid period start date: ${input}`);
  }
  return d;
}

function parseEndDate(input: string): Date {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(input)
    ? `${input}T23:59:59.999Z`
    : input;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid period end date: ${input}`);
  }
  return d;
}

export function generateLpjReport(input: LpjInput): LpjReport {
  const fromDate = parseStartDate(input.period.from);
  const toDate = parseEndDate(input.period.to);
  if (fromDate.getTime() > toDate.getTime()) {
    throw new Error('Period start date must not be later than end date.');
  }

  const orderedBlocks = [...input.blocks].sort((a, b) => a.index - b.index);
  const chainCheck = verifyChain(orderedBlocks);

  const blocksUpToPeriodEnd = orderedBlocks.filter(
    (b) => new Date(b.timestamp).getTime() <= toDate.getTime()
  );

  const periodBlocks = orderedBlocks.filter((b) => {
    const t = new Date(b.timestamp).getTime();
    return t >= fromDate.getTime() && t <= toDate.getTime();
  });

  const activitySummary = computeFinancialSummary(periodBlocks);
  const cumulativeSummary = computeFinancialSummary(blocksUpToPeriodEnd);

  const activeAssets = input.assets.filter((a) => a.status !== 'DISPOSED');
  const categoryMap = new Map<string, { count: number; totalBookValue: number }>();
  let totalAssetBookValue = 0;

  for (const asset of activeAssets) {
    totalAssetBookValue += asset.bookValue;
    const prev = categoryMap.get(asset.category) ?? { count: 0, totalBookValue: 0 };
    categoryMap.set(asset.category, {
      count: prev.count + 1,
      totalBookValue: prev.totalBookValue + asset.bookValue,
    });
  }

  const assetsByCategory: AssetCategorySummary[] = Array.from(categoryMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, val]) => ({
      category,
      count: val.count,
      totalBookValue: val.totalBookValue,
    }));

  const programMap = new Map<string, ProgramLpjSummary>();
  for (const p of input.programs) {
    programMap.set(p.id, {
      programId: p.id,
      name: p.name,
      slug: p.slug,
      type: p.type,
      targetAmount: p.targetAmount ?? null,
      principalReceived: 0,
      yieldGenerated: 0,
      allocatedToMauqufAlaih: 0,
      operationalExpense: 0,
      transactionCount: 0,
    });
  }

  for (const blk of periodBlocks) {
    const prog = programMap.get(blk.data.programId);
    if (!prog) continue;
    prog.transactionCount += 1;
    switch (blk.data.type) {
      case 'INCOME':
      case 'BATCH_SETTLEMENT':
        prog.principalReceived += blk.data.amount;
        break;
      case 'YIELD':
        prog.yieldGenerated += blk.data.amount;
        break;
      case 'ALLOCATION':
        prog.allocatedToMauqufAlaih += blk.data.amount;
        break;
      case 'EXPENSE':
        prog.operationalExpense += blk.data.amount;
        break;
    }
  }

  const feeCheck = checkNazhirFeeCompliance(
    activitySummary.totalYield,
    activitySummary.totalOperational
  );

  const reportBody = {
    standard: 'PSAK 112 & BWI' as const,
    version: '1.0' as const,
    organization: {
      orgName: input.orgName,
      orgSlug: input.orgSlug,
      registrationNumber: input.registrationNumber ?? null,
      currency: input.currency,
    },
    period: input.period,
    integrity: {
      chainValid: chainCheck.valid,
      ...(chainCheck.brokenAtIndex !== undefined
        ? { brokenAtIndex: chainCheck.brokenAtIndex }
        : {}),
      totalChainBlocks: orderedBlocks.length,
      periodBlockCount: periodBlocks.length,
      merkleRoot: chainCheck.merkleRoot,
      latestAnchor: input.latestAnchor ?? null,
    },
    financialPosition: {
      totalAssetBookValue,
      assetsByCategory,
      totalPrincipalAbadi: cumulativeSummary.totalPrincipalAbadi,
      totalPrincipalTemporer: cumulativeSummary.totalPrincipalTemporer,
      cumulativeNetYieldBalance:
        cumulativeSummary.totalYield -
        cumulativeSummary.totalDisbursed -
        cumulativeSummary.totalOperational,
    },
    activitySummary,
    cumulativeSummary,
    programs: Array.from(programMap.values()),
    compliance: {
      principalIntegrity100Pct: activitySummary.akadViolationCount === 0,
      mdrProtectedTransactions: activitySummary.mdrProtectedCount,
      totalMdrSubsidized: activitySummary.totalMdrSubsidized,
      nazhirFeeRatioPct: feeCheck.ratioPct,
      nazhirFeeCap10PctCompliant: feeCheck.compliant,
      maxAllowedNazhirFee: feeCheck.maxAllowedAmount,
      akadViolationCount: activitySummary.akadViolationCount,
      batchSettlementCount: activitySummary.batchSettlementCount,
    },
  };

  const reportHash = sha256(canonicalize(reportBody));

  return {
    ...reportBody,
    generatedAt: (input.generatedAt ?? new Date()).toISOString(),
    reportHash,
  };
}
