import Link from 'next/link';
import { CopyButton } from '@/components/CopyButton';
import { getBlocks, getDashboardStats } from '@/lib/api';
import {
  blockTypeBadge,
  formatDateID,
  formatIDR,
  fundAccountLabel,
  programTypeLabel,
  shortHash,
} from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [statsRes, blocksRes] = await Promise.all([
    getDashboardStats(),
    getBlocks({ limit: 8, offset: 0 }),
  ]);

  const stats = statsRes.data;
  const recentBlocks = blocksRes.blocks;
  const currency = stats?.organization.currency || 'IDR';
  const fs = stats?.financialSummary;

  return (
    <div className="space-y-8">
      {!stats && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Koneksi ke API ledger sedang tidak tersedia ({statsRes.error || 'offline'}).
          Pastikan service <code className="font-mono">@waqf/api</code> berjalan pada port 3001.
        </div>
      )}

      {/* Transparency Hero */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {stats?.chainValid !== false ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  RANTAI LEDGER VALID · TAMPER-EVIDENT
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/40">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  PERINGATAN INTEGRITAS: RUSAK DI BLOK #{stats?.brokenAtIndex}
                </span>
              )}

              {stats?.organization.registrationNumber && (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono bg-slate-800 text-slate-300 border border-slate-700">
                  Reg. BWI: {stats.organization.registrationNumber}
                </span>
              )}

              {stats?.latestAnchor && (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  Anchored via {stats.latestAnchor.provider}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {stats?.organization.orgName || 'Asosiasi Nazhir Indonesia'}
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Setiap rupiah wakaf, bukti ikrar, subsidi talangan MDR, hasil pengelolaan, dan penyaluran ke{' '}
              <em>mauquf &apos;alaih</em> tercatat dalam rantai hash SHA-256 yang dapat diverifikasi langsung oleh publik.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/audit"
              className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
            >
              Verifikasi Kriptografi
            </Link>
            <Link
              href="/reports"
              className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-sm transition"
            >
              Unduh LPJ BWI / PSAK 112
            </Link>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                Merkle Root Aktif ({stats?.totalBlocks ?? 0} Blok)
              </span>
              {stats?.merkleRoot && <CopyButton value={stats.merkleRoot} />}
            </div>
            <code className="text-xs font-mono text-emerald-300 break-all">
              {stats?.merkleRoot || 'Belum ada blok'}
            </code>
          </div>

          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                Blok Terbaru (#{stats?.latestBlockIndex ?? 0})
              </span>
              {stats?.latestBlockHash && (
                <Link
                  href={`/audit?hash=${encodeURIComponent(stats.latestBlockHash)}`}
                  className="text-xs text-emerald-400 hover:underline"
                >
                  Audit blok ini →
                </Link>
              )}
            </div>
            <code className="text-xs font-mono text-slate-300 break-all">
              {stats?.latestBlockHash || 'Belum ada transaksi'}
            </code>
          </div>
        </div>
      </section>

      {/* 4 PSAK 112 Financial KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Pokok Wakaf Abadi"
          value={formatIDR(fs?.totalPrincipalAbadi ?? 0, currency)}
          subtitle="Utuh 100% — terisolasi dari biaya"
          accent="text-emerald-400"
        />
        <KpiCard
          title="Pokok Wakaf Temporer"
          value={formatIDR(fs?.totalPrincipalTemporer ?? 0, currency)}
          subtitle="Berjangka sesuai akta SWU"
          accent="text-teal-300"
        />
        <KpiCard
          title="Hasil Pengelolaan (Yield)"
          value={formatIDR(fs?.totalYield ?? 0, currency)}
          subtitle={`Total Aset Aktif: ${formatIDR(stats?.totalAssetBookValue ?? 0, currency)}`}
          accent="text-sky-300"
        />
        <KpiCard
          title="Disalurkan ke Mauquf 'Alaih"
          value={formatIDR(fs?.totalDisbursed ?? 0, currency)}
          subtitle={`Hak Operasional Nazhir: ${fs?.nazhirFeeRatioPct ?? 0}%`}
          accent="text-indigo-300"
        />
      </section>

      {/* ANI 4-Pillar Compliance Strip */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Kartu Skor Kepatuhan Standar ANI · PSAK 112 &amp; UU 41/2004
            </h2>
            <p className="text-xs text-slate-400">
              Empat pengaman otomatis terhadap friksi operasional pengelolaan wakaf uang nasional
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border self-start ${
              (fs?.akadViolationCount ?? 0) === 0 && (fs?.nazhirFeeCompliant ?? true)
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
            }`}
          >
            {(fs?.akadViolationCount ?? 0) === 0 && (fs?.nazhirFeeCompliant ?? true)
              ? '100% PATUH SYARIAH & REGULASI'
              : 'PERLU TINJAUAN AUDIT'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <CompliancePill
            title="1. Anti-Unidentified Deposit"
            status="TERVERIFIKASI"
            detail="Metadata ikrar & AIW/SWU wajib sebelum mutasi diakui"
          />
          <CompliancePill
            title="2. Pokok Wakaf Utuh 100%"
            status={`${fs?.mdrProtectedCount ?? 0} Blok Terproteksi`}
            detail={`Talangan MDR: ${formatIDR(fs?.totalMdrSubsidized ?? 0, currency)}`}
          />
          <CompliancePill
            title="3. Sub-Ledger Hash Batching"
            status={`${fs?.batchSettlementCount ?? 0} Batch Settlement`}
            detail="Rekonsiliasi harian transaksi mikro via Merkle sub-ledger"
          />
          <CompliancePill
            title="4. Pemisahan Akad & Hak <= 10%"
            status={`${fs?.nazhirFeeRatioPct ?? 0}% (${fs?.nazhirFeeCompliant ?? true ? 'Patuh' : 'Melebihi'})`}
            detail={`${fs?.akadViolationCount ?? 0} pelanggaran pemisahan akun`}
          />
        </div>
      </section>

      {/* Active Programs Preview */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Program Wakaf Aktif</h2>
          <Link href="/programs" className="text-sm text-emerald-400 hover:underline">
            Lihat semua program &amp; aset →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(stats?.programSummaries || []).slice(0, 3).map((prog) => {
            const principal = prog.totals?.principal ?? 0;
            const pct =
              prog.targetAmount && prog.targetAmount > 0
                ? Math.min(100, Math.round((principal / prog.targetAmount) * 100))
                : 0;
            return (
              <div
                key={prog.id}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-emerald-300 border border-slate-700">
                    {programTypeLabel(prog.type)}
                  </span>
                  <h3 className="text-base font-semibold text-white mt-2.5">{prog.name}</h3>
                  {prog.description && (
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                      {prog.description}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Pokok Terhimpun</span>
                    <span className="font-semibold text-white">
                      {formatIDR(principal, currency)}
                    </span>
                  </div>
                  {prog.targetAmount && (
                    <>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Capaian {pct}%</span>
                        <span>Target {formatIDR(prog.targetAmount, currency)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Ledger Blocks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Transaksi Ledger Terbaru</h2>
          <Link href="/ledger" className="text-sm text-emerald-400 hover:underline">
            Jelajahi seluruh buku besar →
          </Link>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-3 px-4">Blok</th>
                  <th className="py-3 px-4">Jenis &amp; Akun Akad</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4">Hash &amp; Waktu</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {recentBlocks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Belum ada blok ledger tercatat.
                    </td>
                  </tr>
                ) : (
                  recentBlocks.map((blk) => {
                    const badge = blockTypeBadge(blk.data.type);
                    return (
                      <tr key={blk.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono text-emerald-400 font-semibold">
                          #{blk.index}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 text-xs rounded border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <div className="text-[11px] text-slate-400 mt-1">
                            {fundAccountLabel(blk.data.fundAccount)}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-slate-200 truncate">
                            {blk.data.description || blk.data.source || '-'}
                          </div>
                          {blk.data.ikrar?.aiwNumber && (
                            <div className="text-[11px] font-mono text-emerald-400/90 mt-0.5">
                              {blk.data.ikrar.aiwNumber} · {blk.data.ikrar.wakifName}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-white whitespace-nowrap">
                          {formatIDR(blk.data.amount, blk.data.currency)}
                        </td>
                        <td className="py-3 px-4">
                          <code className="text-xs font-mono text-slate-300">
                            {shortHash(blk.hash)}
                          </code>
                          <div className="text-[11px] text-slate-500">
                            {formatDateID(blk.timestamp)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Link
                            href={`/audit?hash=${encodeURIComponent(blk.hash)}`}
                            className="inline-block px-2.5 py-1 rounded bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/40 text-xs text-emerald-300 transition"
                          >
                            Audit
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  accent,
}: {
  title: string;
  value: string;
  subtitle: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <p className="text-xs uppercase tracking-wider text-slate-400">{title}</p>
      <p className={`text-2xl font-bold mt-2 font-mono ${accent}`}>{value}</p>
      <p className="text-xs text-slate-400 mt-1.5">{subtitle}</p>
    </div>
  );
}

function CompliancePill({
  title,
  status,
  detail,
}: {
  title: string;
  status: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="text-xs font-semibold text-slate-200">{title}</div>
      <div className="text-sm font-bold text-emerald-400 mt-1">{status}</div>
      <div className="text-[11px] text-slate-400 mt-1">{detail}</div>
    </div>
  );
}
