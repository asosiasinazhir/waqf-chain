import { describe, it, expect } from 'vitest';
import {
  checkNazhirFeeCompliance,
  computeFinancialSummary,
  validateBlockCompliance,
} from './compliance.js';
import { GENESIS_PREV_HASH, computeBlockHash } from './crypto.js';
import type { BlockData, LedgerBlock } from './types.js';

function makeBlock(index: number, prevHash: string, data: BlockData): LedgerBlock {
  const ts = new Date(Date.UTC(2026, 0, 1 + index));
  return {
    id: `b-${index}`,
    index,
    prevHash,
    data,
    hash: computeBlockHash(index, prevHash, data, ts),
    timestamp: ts,
  };
}

describe('ANI & PSAK 112 compliance engine', () => {
  it('rejects unidentified principal deposits without ikrar (Friction #1)', () => {
    const res = validateBlockCompliance({
      type: 'INCOME',
      programId: 'prog-1',
      amount: 10_000_000,
      currency: 'IDR',
      fundAccount: 'WAKAF_ABADI',
    });
    expect(res.compliant).toBe(false);
    expect(res.errors.some((e) => e.code === 'UNIDENTIFIED_DEPOSIT_NO_IKRAR')).toBe(true);
  });

  it('enforces 100% waqf principal integrity with MDR subsidy (Friction #2)', () => {
    const bad = validateBlockCompliance({
      type: 'INCOME',
      programId: 'prog-1',
      amount: 10_000_000,
      currency: 'IDR',
      fundAccount: 'WAKAF_ABADI',
      ikrar: {
        wakifName: 'Hamba Allah',
        akadType: 'WAKAF_UANG_ABADI',
        declaredAt: '2026-05-01T00:00:00Z',
      },
      mdrIntegrity: {
        grossAmount: 10_000_000,
        gatewayFee: 70_000,
        subsidyAmount: 50_000,
        subsidySourceAccount: 'INFAK_TALANGAN',
        netPrincipalAmount: 10_000_000,
      },
    });
    expect(bad.compliant).toBe(false);
    expect(bad.errors.some((e) => e.code === 'MDR_PRINCIPAL_SHORTFALL')).toBe(true);

    const good = validateBlockCompliance({
      type: 'INCOME',
      programId: 'prog-1',
      amount: 10_000_000,
      currency: 'IDR',
      fundAccount: 'WAKAF_ABADI',
      ikrar: {
        wakifName: 'Budi Santoso',
        akadType: 'WAKAF_UANG_ABADI',
        aiwNumber: 'AIW-001/2026',
        declaredAt: '2026-05-01T00:00:00Z',
      },
      mdrIntegrity: {
        grossAmount: 10_000_000,
        gatewayFee: 70_000,
        subsidyAmount: 70_000,
        subsidySourceAccount: 'INFAK_TALANGAN',
        netPrincipalAmount: 10_000_000,
      },
    });
    expect(good.compliant).toBe(true);
    expect(good.warnings).toHaveLength(0);
  });

  it('validates daily batch settlement metadata (Friction #3)', () => {
    const res = validateBlockCompliance({
      type: 'BATCH_SETTLEMENT',
      programId: 'prog-1',
      amount: 5_000_000,
      currency: 'IDR',
      fundAccount: 'WAKAF_ABADI',
      batchSettlement: {
        batchId: 'BATCH-20260501',
        settlementDate: '2026-05-01',
        bankReference: 'BSI-REF-991',
        itemCount: 45,
        subLedgerMerkleRoot: 'a'.repeat(64),
        totalAmount: 5_000_000,
      },
    });
    expect(res.compliant).toBe(true);
  });

  it('blocks operational expenses from principal waqf accounts (Friction #4)', () => {
    const res = validateBlockCompliance({
      type: 'EXPENSE',
      programId: 'prog-1',
      amount: 500_000,
      currency: 'IDR',
      fundAccount: 'WAKAF_ABADI',
      description: 'Gaji admin',
    });
    expect(res.compliant).toBe(false);
    expect(res.errors.some((e) => e.code === 'AKAD_VIOLATION_PRINCIPAL_EXPENSE')).toBe(true);
  });

  it('enforces UU 41/2004 nazhir operational fee cap (<= 10% of yield)', () => {
    expect(checkNazhirFeeCompliance(10_000_000, 1_000_000).compliant).toBe(true);
    expect(checkNazhirFeeCompliance(10_000_000, 1_000_001).compliant).toBe(false);
    expect(checkNazhirFeeCompliance(0, 500_000).compliant).toBe(false);
  });

  it('computes PSAK 112 financial summary without double-counting MDR subsidies', () => {
    const b0 = makeBlock(0, GENESIS_PREV_HASH, {
      type: 'INCOME',
      programId: 'p1',
      amount: 100_000_000,
      currency: 'IDR',
      fundAccount: 'WAKAF_ABADI',
      ikrar: {
        wakifName: 'Wakif Utama',
        akadType: 'WAKAF_UANG_ABADI',
        aiwNumber: 'AIW-01',
        declaredAt: '2026-01-01T00:00:00Z',
      },
      mdrIntegrity: {
        grossAmount: 100_000_000,
        gatewayFee: 500_000,
        subsidyAmount: 500_000,
        subsidySourceAccount: 'INFAK_TALANGAN',
        netPrincipalAmount: 100_000_000,
      },
    });
    const b1 = makeBlock(1, b0.hash, {
      type: 'MDR_SUBSIDY',
      programId: 'p1',
      amount: 500_000,
      currency: 'IDR',
      fundAccount: 'INFAK_TALANGAN',
    });
    const b2 = makeBlock(2, b1.hash, {
      type: 'YIELD',
      programId: 'p1',
      amount: 10_000_000,
      currency: 'IDR',
      fundAccount: 'HASIL_PENGELOLAAN',
    });
    const b3 = makeBlock(3, b2.hash, {
      type: 'ALLOCATION',
      programId: 'p1',
      amount: 5_000_000,
      currency: 'IDR',
      fundAccount: 'HASIL_PENGELOLAAN',
    });
    const b4 = makeBlock(4, b3.hash, {
      type: 'EXPENSE',
      programId: 'p1',
      amount: 900_000,
      currency: 'IDR',
      fundAccount: 'OPERASIONAL_NAZHIR',
    });

    const summary = computeFinancialSummary([b0, b1, b2, b3, b4]);
    expect(summary.totalPrincipalAbadi).toBe(100_000_000);
    expect(summary.totalYield).toBe(10_000_000);
    expect(summary.totalDisbursed).toBe(5_000_000);
    expect(summary.totalOperational).toBe(900_000);
    expect(summary.totalMdrSubsidized).toBe(500_000);
    expect(summary.mdrProtectedCount).toBe(1);
    expect(summary.nazhirFeeRatioPct).toBe(9);
    expect(summary.nazhirFeeCompliant).toBe(true);
    expect(summary.akadViolationCount).toBe(0);
  });
});
