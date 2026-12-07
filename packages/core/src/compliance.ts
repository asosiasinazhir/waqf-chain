import type {
  BlockData,
  ComplianceCheckResult,
  ComplianceIssue,
  FinancialSummary,
  LedgerBlock,
} from './types.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/i;
const FLOAT_EPSILON = 0.01;

export function validateBlockCompliance(data: BlockData): ComplianceCheckResult {
  const errors: ComplianceIssue[] = [];
  const warnings: ComplianceIssue[] = [];

  if (!Number.isFinite(data.amount)) {
    errors.push({
      code: 'INVALID_AMOUNT',
      severity: 'ERROR',
      message: 'Nominal transaksi harus berupa angka yang valid.',
    });
  } else if (data.type === 'CORRECTION') {
    if (data.amount === 0) {
      errors.push({
        code: 'ZERO_CORRECTION_AMOUNT',
        severity: 'ERROR',
        message: 'Nominal koreksi tidak boleh bernilai nol.',
      });
    }
  } else if (data.amount <= 0) {
    errors.push({
      code: 'NON_POSITIVE_AMOUNT',
      severity: 'ERROR',
      message: 'Nominal transaksi harus lebih besar dari 0.',
    });
  }

  // ANI Friction #1: Prevent Unidentified Deposits on principal waqf accounts
  if (
    data.type === 'INCOME' &&
    (data.fundAccount === 'WAKAF_ABADI' || data.fundAccount === 'WAKAF_TEMPORER')
  ) {
    if (!data.ikrar) {
      errors.push({
        code: 'UNIDENTIFIED_DEPOSIT_NO_IKRAR',
        severity: 'ERROR',
        message:
          'Penerimaan pokok wakaf (WAKAF_ABADI/WAKAF_TEMPORER) wajib menyertakan metadata ikrar wakif (mengatasi Unidentified Deposit).',
      });
    } else {
      if (!data.ikrar.wakifName?.trim()) {
        errors.push({
          code: 'MISSING_WAKIF_NAME',
          severity: 'ERROR',
          message: 'Nama wakif pada metadata ikrar wajib diisi.',
        });
      }
      if (!data.ikrar.declaredAt?.trim()) {
        errors.push({
          code: 'MISSING_IKRAR_DATE',
          severity: 'ERROR',
          message: 'Tanggal ikrar wakaf wajib diisi.',
        });
      }
      if (
        data.ikrar.akadType === 'WAKAF_UANG_TEMPORER' &&
        (!data.ikrar.durationMonths || data.ikrar.durationMonths <= 0)
      ) {
        errors.push({
          code: 'MISSING_TEMPORER_DURATION',
          severity: 'ERROR',
          message: 'Wakaf uang temporer wajib mencantumkan jangka waktu (durationMonths > 0).',
        });
      }
      if (!data.ikrar.aiwNumber?.trim()) {
        warnings.push({
          code: 'MISSING_AIW_NUMBER',
          severity: 'WARNING',
          message: 'Nomor AIW/SWU belum terisi; segera lengkapi untuk audit LKS-PWU/BWI.',
        });
      }
    }
  }

  // ANI Friction #2: Guarantee 100% Waqf Principal Integrity (MDR Subsidy protection)
  if (data.mdrIntegrity) {
    const { grossAmount, gatewayFee, subsidyAmount, netPrincipalAmount } =
      data.mdrIntegrity;

    if (grossAmount <= 0 || gatewayFee < 0 || subsidyAmount < 0) {
      errors.push({
        code: 'INVALID_MDR_VALUES',
        severity: 'ERROR',
        message: 'Nilai grossAmount, gatewayFee, dan subsidyAmount pada mdrIntegrity tidak valid.',
      });
    } else {
      if (subsidyAmount + FLOAT_EPSILON < gatewayFee) {
        errors.push({
          code: 'MDR_PRINCIPAL_SHORTFALL',
          severity: 'ERROR',
          message:
            'Subsidi talangan MDR harus minimal sama dengan biaya payment gateway agar pokok wakaf utuh 100%.',
        });
      }
      if (
        Math.abs(grossAmount - gatewayFee + subsidyAmount - grossAmount) >= FLOAT_EPSILON ||
        Math.abs(netPrincipalAmount - grossAmount) >= FLOAT_EPSILON ||
        Math.abs(data.amount - grossAmount) >= FLOAT_EPSILON
      ) {
        errors.push({
          code: 'MDR_RECONCILIATION_MISMATCH',
          severity: 'ERROR',
          message:
            'Rekonsiliasi keutuhan pokok MDR tidak seimbang (netPrincipalAmount dan data.amount harus sama dengan grossAmount).',
        });
      }
    }
  }

  // ANI Friction #3: Daily Batch Settlement Sub-Ledger Hash Batching
  if (data.type === 'BATCH_SETTLEMENT') {
    if (!data.batchSettlement) {
      errors.push({
        code: 'MISSING_BATCH_SETTLEMENT',
        severity: 'ERROR',
        message: 'Blok BATCH_SETTLEMENT wajib menyertakan metadata batchSettlement.',
      });
    } else {
      const b = data.batchSettlement;
      if (!b.batchId?.trim() || !b.bankReference?.trim() || !b.settlementDate?.trim()) {
        errors.push({
          code: 'INCOMPLETE_BATCH_METADATA',
          severity: 'ERROR',
          message: 'batchId, bankReference, dan settlementDate wajib diisi pada BATCH_SETTLEMENT.',
        });
      }
      if (!Number.isInteger(b.itemCount) || b.itemCount <= 0) {
        errors.push({
          code: 'INVALID_BATCH_ITEM_COUNT',
          severity: 'ERROR',
          message: 'itemCount pada BATCH_SETTLEMENT harus bilangan bulat > 0.',
        });
      }
      if (!HEX_64_REGEX.test(b.subLedgerMerkleRoot)) {
        errors.push({
          code: 'INVALID_SUBLEDGER_MERKLE_ROOT',
          severity: 'ERROR',
          message: 'subLedgerMerkleRoot harus berupa hash SHA-256 hex 64 karakter yang valid.',
        });
      }
      if (Math.abs(b.totalAmount - data.amount) >= FLOAT_EPSILON) {
        errors.push({
          code: 'BATCH_TOTAL_MISMATCH',
          severity: 'ERROR',
          message: 'totalAmount pada batchSettlement harus sama dengan nominal blok.',
        });
      }
    }
  }

  // ANI Friction #4: PSAK 112 Strict Account Separation (Akad Isolation)
  if (
    data.type === 'EXPENSE' &&
    (data.fundAccount === 'WAKAF_ABADI' || data.fundAccount === 'WAKAF_TEMPORER')
  ) {
    errors.push({
      code: 'AKAD_VIOLATION_PRINCIPAL_EXPENSE',
      severity: 'ERROR',
      message:
        'Pelanggaran PSAK 112 & UU 41/2004: Biaya operasional (EXPENSE) dilarang mengambil dari akun pokok wakaf (WAKAF_ABADI/WAKAF_TEMPORER).',
    });
  }

  if (
    data.type === 'MDR_SUBSIDY' &&
    data.fundAccount &&
    data.fundAccount !== 'INFAK_TALANGAN' &&
    data.fundAccount !== 'OPERASIONAL_NAZHIR'
  ) {
    errors.push({
      code: 'AKAD_VIOLATION_MDR_SOURCE',
      severity: 'ERROR',
      message:
        'Sumber talangan MDR_SUBSIDY hanya boleh berasal dari akun INFAK_TALANGAN atau OPERASIONAL_NAZHIR.',
    });
  }

  // Append-only correction rules
  if (data.type === 'CORRECTION') {
    if (!data.correctionOfHash || !HEX_64_REGEX.test(data.correctionOfHash)) {
      errors.push({
        code: 'MISSING_CORRECTION_TARGET',
        severity: 'ERROR',
        message: 'Blok CORRECTION wajib menyertakan hash blok asal (correctionOfHash) yang valid.',
      });
    }
    if (!data.description?.trim()) {
      errors.push({
        code: 'MISSING_CORRECTION_REASON',
        severity: 'ERROR',
        message: 'Blok CORRECTION wajib menyertakan alasan koreksi pada description.',
      });
    }
  }

  return {
    compliant: errors.length === 0,
    errors,
    warnings,
  };
}

export function checkNazhirFeeCompliance(
  totalYield: number,
  totalOperational: number
): {
  ratioPct: number;
  compliant: boolean;
  maxAllowedAmount: number;
} {
  const maxAllowedAmount = Number((totalYield * 0.1).toFixed(2));
  if (totalYield <= 0) {
    return {
      ratioPct: totalOperational > 0 ? 100 : 0,
      compliant: totalOperational <= 0,
      maxAllowedAmount: 0,
    };
  }

  const ratioPct = Number(((totalOperational / totalYield) * 100).toFixed(2));
  return {
    ratioPct,
    compliant: totalOperational <= maxAllowedAmount + FLOAT_EPSILON,
    maxAllowedAmount,
  };
}

export function computeFinancialSummary(blocks: LedgerBlock[]): FinancialSummary {
  let totalPrincipalAbadi = 0;
  let totalPrincipalTemporer = 0;
  let totalYield = 0;
  let totalDisbursed = 0;
  let totalOperational = 0;
  let mdrIntegrityTotal = 0;
  let mdrSubsidyBlockTotal = 0;
  let mdrProtectedCount = 0;
  let batchSettlementCount = 0;
  let akadViolationCount = 0;

  for (const block of blocks) {
    const d = block.data;
    const compliance = validateBlockCompliance(d);
    if (!compliance.compliant) {
      akadViolationCount += 1;
    }

    if (d.mdrIntegrity) {
      mdrIntegrityTotal += d.mdrIntegrity.subsidyAmount;
      mdrProtectedCount += 1;
    }

    switch (d.type) {
      case 'INCOME': {
        if (d.fundAccount === 'WAKAF_TEMPORER' || d.ikrar?.akadType === 'WAKAF_UANG_TEMPORER') {
          totalPrincipalTemporer += d.amount;
        } else {
          totalPrincipalAbadi += d.amount;
        }
        break;
      }
      case 'BATCH_SETTLEMENT': {
        batchSettlementCount += 1;
        if (d.fundAccount === 'WAKAF_TEMPORER') {
          totalPrincipalTemporer += d.amount;
        } else {
          totalPrincipalAbadi += d.amount;
        }
        break;
      }
      case 'YIELD': {
        totalYield += d.amount;
        break;
      }
      case 'ALLOCATION': {
        totalDisbursed += d.amount;
        break;
      }
      case 'EXPENSE': {
        totalOperational += d.amount;
        break;
      }
      case 'MDR_SUBSIDY': {
        mdrSubsidyBlockTotal += d.amount;
        break;
      }
      case 'CORRECTION': {
        if (d.fundAccount === 'WAKAF_TEMPORER') {
          totalPrincipalTemporer += d.amount;
        } else if (d.fundAccount === 'WAKAF_ABADI') {
          totalPrincipalAbadi += d.amount;
        } else if (d.fundAccount === 'HASIL_PENGELOLAAN') {
          totalYield += d.amount;
        } else if (d.fundAccount === 'OPERASIONAL_NAZHIR') {
          totalOperational += d.amount;
        }
        break;
      }
    }
  }

  const feeCheck = checkNazhirFeeCompliance(totalYield, totalOperational);

  return {
    totalBlocks: blocks.length,
    totalPrincipalAbadi,
    totalPrincipalTemporer,
    totalYield,
    totalDisbursed,
    totalOperational,
    totalMdrSubsidized: Math.max(mdrIntegrityTotal, mdrSubsidyBlockTotal),
    mdrProtectedCount,
    batchSettlementCount,
    nazhirFeeRatioPct: feeCheck.ratioPct,
    nazhirFeeCompliant: feeCheck.compliant,
    akadViolationCount,
  };
}
