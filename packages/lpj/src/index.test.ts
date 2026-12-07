import { describe, it, expect } from 'vitest';
import { GENESIS_PREV_HASH, computeBlockHash, type BlockData, type LedgerBlock } from '@waqf/core';
import {
  formatLpjCsv,
  formatLpjJson,
  formatLpjMarkdown,
  generateLpjReport,
} from './index.js';

function buildSampleBlocks(): LedgerBlock[] {
  const entries: Array<{ ts: string; data: BlockData }> = [
    {
      ts: '2026-01-10T08:00:00.000Z',
      data: {
        type: 'INCOME',
        programId: 'prog-1',
        amount: 50_000_000,
        currency: 'IDR',
        fundAccount: 'WAKAF_ABADI',
        ikrar: {
          wakifName: 'H. Ahmad',
          aiwNumber: 'AIW-01',
          akadType: 'WAKAF_UANG_ABADI',
          declaredAt: '2026-01-10T08:00:00.000Z',
        },
        mdrIntegrity: {
          grossAmount: 50_000_000,
          gatewayFee: 250_000,
          subsidyAmount: 250_000,
          subsidySourceAccount: 'INFAK_TALANGAN',
          netPrincipalAmount: 50_000_000,
        },
      },
    },
    {
      ts: '2026-02-05T10:00:00.000Z',
      data: {
        type: 'YIELD',
        programId: 'prog-1',
        amount: 5_000_000,
        currency: 'IDR',
        fundAccount: 'HASIL_PENGELOLAAN',
      },
    },
    {
      ts: '2026-02-15T10:00:00.000Z',
      data: {
        type: 'ALLOCATION',
        programId: 'prog-1',
        amount: 3_000_000,
        currency: 'IDR',
        fundAccount: 'HASIL_PENGELOLAAN',
      },
    },
    {
      ts: '2026-02-20T10:00:00.000Z',
      data: {
        type: 'EXPENSE',
        programId: 'prog-1',
        amount: 450_000,
        currency: 'IDR',
        fundAccount: 'OPERASIONAL_NAZHIR',
      },
    },
  ];

  const blocks: LedgerBlock[] = [];
  let prev = GENESIS_PREV_HASH;
  for (let i = 0; i < entries.length; i++) {
    const timestamp = new Date(entries[i].ts);
    const hash = computeBlockHash(i, prev, entries[i].data, timestamp);
    blocks.push({
      id: `blk-${i}`,
      index: i,
      prevHash: prev,
      data: entries[i].data,
      hash,
      timestamp,
    });
    prev = hash;
  }
  return blocks;
}

describe('@waqf/lpj', () => {
  it('generates PSAK 112 & BWI report with period filtering, cumulative balances, and deterministic hash', () => {
    const blocks = buildSampleBlocks();
    const baseInput = {
      orgName: '=Dangerous Nazhir Name',
      orgSlug: 'ani-demo',
      registrationNumber: '3.3.00001',
      currency: 'IDR',
      period: { from: '2026-02-01', to: '2026-02-28' },
      blocks,
      programs: [
        {
          id: 'prog-1',
          name: 'Wakaf Agro',
          slug: 'wakaf-agro',
          type: 'WAKAF_PRODUKTIF',
          targetAmount: 100_000_000,
          status: 'ACTIVE',
        },
      ],
      assets: [
        {
          id: 'asset-1',
          name: 'Greenhouse',
          category: 'FISIK',
          bookValue: 40_000_000,
          status: 'ACTIVE',
          programId: 'prog-1',
        },
        {
          id: 'asset-2',
          name: 'Disposed Asset',
          category: 'LIKUID',
          bookValue: 99_000_000,
          status: 'DISPOSED',
          programId: 'prog-1',
        },
      ],
      generatedAt: new Date('2026-03-01T00:00:00.000Z'),
    };

    const report1 = generateLpjReport(baseInput);
    const report2 = generateLpjReport(baseInput);

    expect(report1.reportHash).toBe(report2.reportHash);
    expect(report1.integrity.chainValid).toBe(true);
    expect(report1.integrity.totalChainBlocks).toBe(4);
    expect(report1.integrity.periodBlockCount).toBe(3);

    // Position is cumulative through Feb 28
    expect(report1.financialPosition.totalAssetBookValue).toBe(40_000_000);
    expect(report1.financialPosition.totalPrincipalAbadi).toBe(50_000_000);
    expect(report1.financialPosition.cumulativeNetYieldBalance).toBe(1_550_000);

    // Activity is Feb-only
    expect(report1.activitySummary.totalPrincipalAbadi).toBe(0);
    expect(report1.activitySummary.totalYield).toBe(5_000_000);
    expect(report1.activitySummary.totalDisbursed).toBe(3_000_000);
    expect(report1.activitySummary.totalOperational).toBe(450_000);

    // Compliance
    expect(report1.compliance.nazhirFeeRatioPct).toBe(9);
    expect(report1.compliance.nazhirFeeCap10PctCompliant).toBe(true);
    expect(report1.compliance.principalIntegrity100Pct).toBe(true);

    const md = formatLpjMarkdown(report1);
    expect(md).toContain('PSAK 112 & BWI');
    expect(md).toContain(report1.reportHash);

    const csv = formatLpjCsv(report1);
    expect(csv).toContain("'=Dangerous Nazhir Name");

    const json = JSON.parse(formatLpjJson(report1));
    expect(json.reportHash).toBe(report1.reportHash);
  });
});
