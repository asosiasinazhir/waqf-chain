import type { LpjReport } from './types.js';

function formatCurrency(amount: number, currency: string): string {
  if (currency === 'IDR') {
    return `Rp ${amount.toLocaleString('id-ID')}`;
  }
  return `${currency} ${amount.toLocaleString('en-US')}`;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function formatLpjJson(report: LpjReport): string {
  return JSON.stringify(report, null, 2);
}

export function formatLpjMarkdown(report: LpjReport): string {
  const cur = report.organization.currency;
  const lines: string[] = [
    `# Laporan Pertanggungjawaban Pengelolaan Wakaf (${report.standard})`,
    '',
    `- **Lembaga Nazhir:** ${report.organization.orgName} (\`${report.organization.orgSlug}\`)`,
    `- **Nomor Registrasi BWI:** ${report.organization.registrationNumber || 'Belum tercatat'}`,
    `- **Periode Pelaporan:** ${report.period.from} s.d. ${report.period.to}`,
    `- **Integritas Ledger:** ${report.integrity.chainValid ? 'VALID (Tamper-Evident)' : `TIDAK VALID (Rusak pada indeks #${report.integrity.brokenAtIndex})`} · Total Blok: ${report.integrity.totalChainBlocks}`,
    `- **Merkle Root:** \`${report.integrity.merkleRoot}\``,
    `- **Anchor Eksternal:** ${report.integrity.latestAnchor ? `${report.integrity.latestAnchor.provider} (\`${report.integrity.latestAnchor.externalRef}\`)` : 'Belum di-anchor'}`,
    '',
    '## 1. Laporan Posisi Keuangan Wakaf (Kumulatif)',
    '',
    '| Komponen | Nilai |',
    '| :--- | ---: |',
    `| Aset Wakaf Produktif & Likuid (Nilai Buku Aktif) | ${formatCurrency(report.financialPosition.totalAssetBookValue, cur)} |`,
    `| Saldo Pokok Wakaf Abadi | ${formatCurrency(report.financialPosition.totalPrincipalAbadi, cur)} |`,
    `| Saldo Pokok Wakaf Temporer | ${formatCurrency(report.financialPosition.totalPrincipalTemporer, cur)} |`,
    `| Saldo Neto Hasil Pengelolaan (Belum Disalurkan) | ${formatCurrency(report.financialPosition.cumulativeNetYieldBalance, cur)} |`,
    '',
    '### Rincian Aset per Kategori',
    '',
    '| Kategori | Jumlah Unit | Nilai Buku |',
    '| :--- | ---: | ---: |',
    ...(report.financialPosition.assetsByCategory.length > 0
      ? report.financialPosition.assetsByCategory.map(
          (a) => `| ${a.category} | ${a.count} | ${formatCurrency(a.totalBookValue, cur)} |`
        )
      : ['| - | 0 | Rp 0 |']),
    '',
    '## 2. Laporan Aktivitas Periode Berjalan',
    '',
    '| Aktivitas | Nilai |',
    '| :--- | ---: |',
    `| Penerimaan Pokok Wakaf Abadi | ${formatCurrency(report.activitySummary.totalPrincipalAbadi, cur)} |`,
    `| Penerimaan Pokok Wakaf Temporer | ${formatCurrency(report.activitySummary.totalPrincipalTemporer, cur)} |`,
    `| Hasil Pengelolaan Wakaf (Yield) | ${formatCurrency(report.activitySummary.totalYield, cur)} |`,
    `| Penyaluran ke Mauquf 'Alaih | ${formatCurrency(report.activitySummary.totalDisbursed, cur)} |`,
    `| Biaya Operasional / Hak Nazhir | ${formatCurrency(report.activitySummary.totalOperational, cur)} |`,
    `| Talangan Subsidi MDR Payment Gateway | ${formatCurrency(report.activitySummary.totalMdrSubsidized, cur)} |`,
    '',
    '## 3. Ringkasan per Program Wakaf',
    '',
    '| Program | Jenis | Pokok Diterima | Hasil Pengelolaan | Disalurkan | Operasional |',
    '| :--- | :--- | ---: | ---: | ---: | ---: |',
    ...(report.programs.length > 0
      ? report.programs.map(
          (p) =>
            `| ${p.name} | ${p.type} | ${formatCurrency(p.principalReceived, cur)} | ${formatCurrency(p.yieldGenerated, cur)} | ${formatCurrency(p.allocatedToMauqufAlaih, cur)} | ${formatCurrency(p.operationalExpense, cur)} |`
        )
      : ['| Belum ada program | - | Rp 0 | Rp 0 | Rp 0 | Rp 0 |']),
    '',
    '## 4. Kepatuhan Syariah, ANI & Regulasi (UU 41/2004 & PSAK 112)',
    '',
    `- **Keutuhan Pokok Wakaf 100% (Anti-MDR Erosion & Pemisahan Akad):** ${report.compliance.principalIntegrity100Pct ? 'PATUH' : `ADA ${report.compliance.akadViolationCount} PELANGGARAN`}`,
    `- **Transaksi Terproteksi Talangan MDR:** ${report.compliance.mdrProtectedTransactions} blok (${formatCurrency(report.compliance.totalMdrSubsidized, cur)})`,
    `- **Batch Settlement Harian (Sub-Ledger Hash):** ${report.compliance.batchSettlementCount} batch`,
    `- **Rasio Hak Operasional Nazhir (Batas Maks 10% Hasil Neto):** ${report.compliance.nazhirFeeRatioPct}% — **${report.compliance.nazhirFeeCap10PctCompliant ? 'PATUH' : 'MELEBIHI BATAS'}** (Batas maks periode ini: ${formatCurrency(report.compliance.maxAllowedNazhirFee, cur)})`,
    '',
    '---',
    `Dibuat pada \`${report.generatedAt}\` · Sidik Jari Laporan (SHA-256): \`${report.reportHash}\``,
  ];

  return lines.join('\n');
}

export function formatLpjCsv(report: LpjReport): string {
  const rows: Array<Array<string | number | boolean | null>> = [
    ['Section', 'Item', 'Category_Or_Type', 'Count', 'Amount', 'Currency', 'Status_Or_Ref'],
    [
      'METADATA',
      report.organization.orgName,
      report.organization.registrationNumber || '',
      report.integrity.totalChainBlocks,
      '',
      report.organization.currency,
      report.integrity.chainValid ? 'VALID' : 'INVALID',
    ],
    [
      'METADATA',
      'MerkleRoot',
      'SHA256',
      report.integrity.periodBlockCount,
      '',
      '',
      report.integrity.merkleRoot,
    ],
    [
      'POSITION',
      'TotalAssetBookValue',
      'ASSET',
      report.financialPosition.assetsByCategory.reduce((s, a) => s + a.count, 0),
      report.financialPosition.totalAssetBookValue,
      report.organization.currency,
      'ACTIVE',
    ],
    [
      'POSITION',
      'TotalPrincipalAbadi',
      'WAKAF_ABADI',
      '',
      report.financialPosition.totalPrincipalAbadi,
      report.organization.currency,
      '',
    ],
    [
      'POSITION',
      'TotalPrincipalTemporer',
      'WAKAF_TEMPORER',
      '',
      report.financialPosition.totalPrincipalTemporer,
      report.organization.currency,
      '',
    ],
    [
      'POSITION',
      'CumulativeNetYieldBalance',
      'HASIL_PENGELOLAAN',
      '',
      report.financialPosition.cumulativeNetYieldBalance,
      report.organization.currency,
      '',
    ],
    [
      'ACTIVITY',
      'PrincipalAbadiReceived',
      'INCOME',
      '',
      report.activitySummary.totalPrincipalAbadi,
      report.organization.currency,
      '',
    ],
    [
      'ACTIVITY',
      'PrincipalTemporerReceived',
      'INCOME',
      '',
      report.activitySummary.totalPrincipalTemporer,
      report.organization.currency,
      '',
    ],
    [
      'ACTIVITY',
      'YieldGenerated',
      'YIELD',
      '',
      report.activitySummary.totalYield,
      report.organization.currency,
      '',
    ],
    [
      'ACTIVITY',
      'DisbursedToMauqufAlaih',
      'ALLOCATION',
      '',
      report.activitySummary.totalDisbursed,
      report.organization.currency,
      '',
    ],
    [
      'ACTIVITY',
      'OperationalExpense',
      'EXPENSE',
      '',
      report.activitySummary.totalOperational,
      report.organization.currency,
      report.compliance.nazhirFeeCap10PctCompliant ? 'COMPLIANT_<=10%' : 'EXCEEDS_10%',
    ],
    [
      'ACTIVITY',
      'MdrSubsidyProtected',
      'MDR_SUBSIDY',
      report.compliance.mdrProtectedTransactions,
      report.compliance.totalMdrSubsidized,
      report.organization.currency,
      '',
    ],
    ...report.programs.map((p) => [
      'PROGRAM',
      p.name,
      p.type,
      p.transactionCount,
      p.principalReceived,
      report.organization.currency,
      `yield=${p.yieldGenerated};allocated=${p.allocatedToMauqufAlaih};expense=${p.operationalExpense}`,
    ]),
    [
      'COMPLIANCE',
      'ReportHash',
      'SHA256',
      '',
      '',
      '',
      report.reportHash,
    ],
  ];

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
