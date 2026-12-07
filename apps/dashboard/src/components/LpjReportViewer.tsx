'use client';

import { useState } from 'react';
import { CopyButton } from './CopyButton';
import { getLpjReport } from '@/lib/api';
import { assetCategoryLabel, formatIDR, programTypeLabel } from '@/lib/format';
import type { LpjReportResponse } from '@/lib/types';

interface Props {
  initialReport: LpjReportResponse | null;
  initialFrom: string;
  initialTo: string;
}

export function LpjReportViewer({ initialReport, initialFrom, initialTo }: Props) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [report, setReport] = useState<LpjReportResponse | null>(initialReport);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshReport(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await getLpjReport({ from, to }, true);
    if (!res.data) {
      setError(res.error || 'Gagal memuat laporan LPJ');
    } else {
      setReport(res.data);
    }
    setLoading(false);
  }

  const downloadBase = `/api/v1/reports/lpj?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const currency = report?.organization.currency || 'IDR';

  return (
    <div className="space-y-6">
      {/* Controls & Download Bar */}
      <form
        onSubmit={refreshReport}
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition"
          >
            {loading ? 'Menghitung...' : 'Muat Periode'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`${downloadBase}&format=markdown`}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition"
          >
            Unduh Markdown (.md)
          </a>
          <a
            href={`${downloadBase}&format=csv`}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition"
          >
            Unduh Excel CSV (.csv)
          </a>
          <a
            href={`${downloadBase}&format=json`}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-emerald-300 transition"
          >
            Buka JSON API
          </a>
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {report && (
        <div className="space-y-6">
          {/* Header Fingerprint */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono text-emerald-400">{report.standard}</div>
              <h2 className="text-lg font-bold text-white">{report.organization.orgName}</h2>
              <div className="text-xs text-slate-400">
                Periode {report.period.from} s.d. {report.period.to} ·{' '}
                {report.integrity.periodBlockCount} transaksi pada periode (dari{' '}
                {report.integrity.totalChainBlocks} blok total)
              </div>
            </div>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 max-w-md w-full">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Sidik Jari Laporan (SHA-256)</span>
                <CopyButton value={report.reportHash} />
              </div>
              <code className="text-[11px] font-mono text-emerald-300 break-all">
                {report.reportHash}
              </code>
            </div>
          </div>

          {/* Position & Activity Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
              <h3 className="text-base font-semibold text-white">
                1. Posisi Keuangan Wakaf (Kumulatif)
              </h3>
              <dl className="space-y-2.5 text-sm">
                <Row
                  label="Total Nilai Buku Aset Aktif"
                  value={formatIDR(report.financialPosition.totalAssetBookValue, currency)}
                />
                <Row
                  label="Saldo Pokok Wakaf Abadi"
                  value={formatIDR(report.financialPosition.totalPrincipalAbadi, currency)}
                  highlight
                />
                <Row
                  label="Saldo Pokok Wakaf Temporer"
                  value={formatIDR(report.financialPosition.totalPrincipalTemporer, currency)}
                />
                <Row
                  label="Saldo Neto Hasil Pengelolaan"
                  value={formatIDR(report.financialPosition.cumulativeNetYieldBalance, currency)}
                />
              </dl>

              {report.financialPosition.assetsByCategory.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="text-xs uppercase text-slate-400">Rincian Kategori Aset</div>
                  {report.financialPosition.assetsByCategory.map((a) => (
                    <div key={a.category} className="flex justify-between text-xs text-slate-300">
                      <span>
                        {assetCategoryLabel(a.category)} ({a.count} unit)
                      </span>
                      <span className="font-mono">{formatIDR(a.totalBookValue, currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
              <h3 className="text-base font-semibold text-white">
                2. Aktivitas &amp; Kepatuhan Periode Terpilih
              </h3>
              <dl className="space-y-2.5 text-sm">
                <Row
                  label="Penerimaan Pokok Abadi"
                  value={formatIDR(report.activitySummary.totalPrincipalAbadi, currency)}
                />
                <Row
                  label="Penerimaan Pokok Temporer"
                  value={formatIDR(report.activitySummary.totalPrincipalTemporer, currency)}
                />
                <Row
                  label="Hasil Pengelolaan (Yield)"
                  value={formatIDR(report.activitySummary.totalYield, currency)}
                />
                <Row
                  label="Penyaluran ke Mauquf 'Alaih"
                  value={formatIDR(report.activitySummary.totalDisbursed, currency)}
                />
                <Row
                  label="Biaya Operasional Nazhir"
                  value={`${formatIDR(report.activitySummary.totalOperational, currency)} (${report.compliance.nazhirFeeRatioPct}%)`}
                />
                <Row
                  label="Talangan Subsidi MDR"
                  value={formatIDR(report.compliance.totalMdrSubsidized, currency)}
                />
              </dl>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-2 text-xs">
                <span
                  className={`px-2.5 py-1 rounded border ${
                    report.compliance.principalIntegrity100Pct
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  Pokok Utuh 100%: {report.compliance.principalIntegrity100Pct ? 'PATUH' : 'GAGAL'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded border ${
                    report.compliance.nazhirFeeCap10PctCompliant
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  Hak Nazhir &lt;= 10%: {report.compliance.nazhirFeeCap10PctCompliant ? 'PATUH' : 'MELEBIHI'}
                </span>
              </div>
            </div>
          </div>

          {/* Program Breakdown */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800">
              <h3 className="text-base font-semibold text-white">
                3. Realisasi per Program Wakaf
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900 border-b border-slate-800 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-3 px-4">Program</th>
                    <th className="py-3 px-4">Jenis</th>
                    <th className="py-3 px-4 text-right">Pokok Masuk</th>
                    <th className="py-3 px-4 text-right">Hasil Pengelolaan</th>
                    <th className="py-3 px-4 text-right">Disalurkan</th>
                    <th className="py-3 px-4 text-right">Operasional</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {report.programs.map((p) => (
                    <tr key={p.programId} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium text-white">{p.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-400">
                        {programTypeLabel(p.type)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-300">
                        {formatIDR(p.principalReceived, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sky-300">
                        {formatIDR(p.yieldGenerated, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-indigo-300">
                        {formatIDR(p.allocatedToMauqufAlaih, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-amber-300">
                        {formatIDR(p.operationalExpense, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-800/50 pb-2">
      <dt className="text-slate-400">{label}</dt>
      <dd
        className={`font-mono font-semibold ${
          highlight ? 'text-emerald-400' : 'text-white'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
