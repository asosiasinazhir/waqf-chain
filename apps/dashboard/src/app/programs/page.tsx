import { getAssets, getDashboardStats } from '@/lib/api';
import {
  assetCategoryLabel,
  formatIDR,
  programTypeLabel,
} from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ProgramsPage() {
  const [statsRes, assetsRes] = await Promise.all([
    getDashboardStats(),
    getAssets(),
  ]);

  const stats = statsRes.data;
  const programs = stats?.programSummaries ?? [];
  const assets = assetsRes.data ?? [];
  const currency = stats?.organization.currency || 'IDR';
  const programNameMap = new Map(programs.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold text-white">Program Wakaf &amp; Portofolio Aset</h1>
        <p className="text-sm text-slate-400 mt-1">
          Alokasi hasil pengelolaan wakaf tunduk pada ketentuan batas hak operasional nazhir maksimal 10% (UU No. 41/2004).
        </p>
      </div>

      {/* Programs Grid */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">Program Wakaf Aktif ({programs.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {programs.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
              Belum ada program wakaf terdaftar.
            </div>
          ) : (
            programs.map((prog) => {
              const principal = prog.totals?.principal ?? 0;
              const yieldAmt = prog.totals?.yieldAmount ?? 0;
              const disbursed = prog.totals?.disbursed ?? 0;
              const pct =
                prog.targetAmount && prog.targetAmount > 0
                  ? Math.min(100, Math.round((principal / prog.targetAmount) * 100))
                  : 0;

              return (
                <div
                  key={prog.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {programTypeLabel(prog.type)}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {prog.totals?.blockCount ?? 0} blok
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{prog.name}</h3>
                    {prog.description && (
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {prog.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-4">
                    {/* Target Progress */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Pokok Terhimpun</span>
                        <span className="font-mono font-semibold text-white">
                          {formatIDR(principal, currency)}
                        </span>
                      </div>
                      {prog.targetAmount && (
                        <>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] text-slate-500">
                            <span>{pct}% tercapai</span>
                            <span>Target {formatIDR(prog.targetAmount, currency)}</span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Realized Yield & Disbursed */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5">
                        <div className="text-slate-400 text-[11px]">Hasil Pengelolaan</div>
                        <div className="font-mono font-semibold text-sky-300 mt-0.5">
                          {formatIDR(yieldAmt, currency)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5">
                        <div className="text-slate-400 text-[11px]">Disalurkan</div>
                        <div className="font-mono font-semibold text-indigo-300 mt-0.5">
                          {formatIDR(disbursed, currency)}
                        </div>
                      </div>
                    </div>

                    {/* Allocation Ratio Bar */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-slate-400 flex justify-between">
                        <span>Rasio Akad Hasil Pengelolaan</span>
                        <span className="font-mono">
                          {prog.allocationRatio.program}% / {prog.allocationRatio.reinvestasi}% /{' '}
                          {prog.allocationRatio.operasional}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden flex bg-slate-800">
                        <div
                          className="bg-emerald-500"
                          style={{ width: `${prog.allocationRatio.program}%` }}
                          title="Mauquf Alaih"
                        />
                        <div
                          className="bg-sky-500"
                          style={{ width: `${prog.allocationRatio.reinvestasi}%` }}
                          title="Reinvestasi"
                        />
                        <div
                          className="bg-amber-400"
                          style={{ width: `${prog.allocationRatio.operasional}%` }}
                          title="Operasional Nazhir"
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Program ({prog.allocationRatio.program}%)</span>
                        <span>Reinvestasi ({prog.allocationRatio.reinvestasi}%)</span>
                        <span>Nazhir ({prog.allocationRatio.operasional}%)</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Assets Inventory Table */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">
            Inventaris Aset Wakaf ({assets.length})
          </h2>
          <div className="text-sm font-mono text-emerald-400">
            Total Nilai Buku Aktif: {formatIDR(stats?.totalAssetBookValue ?? 0, currency)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-3 px-4">Nama Aset</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Program Terkait</th>
                  <th className="py-3 px-4">Lokasi / Kustodian</th>
                  <th className="py-3 px-4 text-right">Nilai Buku</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {assets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Belum ada aset tercatat.
                    </td>
                  </tr>
                ) : (
                  assets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-medium text-white">{asset.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-300">
                        {assetCategoryLabel(asset.category)}
                      </td>
                      <td className="py-3 px-4 text-xs text-emerald-300">
                        {asset.programId
                          ? programNameMap.get(asset.programId) || asset.programId
                          : '-'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400">
                        {asset.location || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-white whitespace-nowrap">
                        {formatIDR(asset.bookValue, currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="px-2 py-0.5 rounded text-xs font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {asset.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
