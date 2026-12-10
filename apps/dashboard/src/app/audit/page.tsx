import { Suspense } from 'react';
import { AuditVerifier } from '@/components/AuditVerifier';
import { GovernanceBundleVerifier } from '@/components/GovernanceBundleVerifier';
import { getAnchors, getBlocks, getChainVerification } from '@/lib/api';
import { formatDateID, shortHash } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  const [chainRes, anchorsRes, blocksRes] = await Promise.all([
    getChainVerification(),
    getAnchors(),
    getBlocks({ limit: 8, offset: 0 }),
  ]);

  const chain = chainRes.data;
  const anchors = anchorsRes.data ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Audit Rantai &amp; Verifikasi Publik</h1>
        <p className="text-sm text-slate-400 mt-1">
          Pemeriksaan keutuhan seluruh rantai hash ledger, tanda tangan kriptografis Ed25519, serta riwayat anchoring eksternal.
        </p>
      </div>

      {/* Full Chain Status */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <div className="text-xs uppercase text-slate-400">Status Rantai</div>
          <div
            className={`text-lg font-bold mt-1 ${
              chain?.valid ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {chain ? (chain.valid ? 'VALID ✅' : `RUSAK #${chain.brokenAtIndex} ❌`) : 'OFFLINE'}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {chain?.totalBlocks ?? 0} blok diperiksa
          </div>
        </div>

        <div>
          <div className="text-xs uppercase text-slate-400">Tanda Tangan Ed25519</div>
          <div className="text-lg font-bold text-cyan-300 mt-1">
            {chain?.signatureChecks.validSignatures ?? 0} / {chain?.signatureChecks.totalSigned ?? 0}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {chain?.signatureChecks.hasPublicKey ? 'Kunci publik aktif' : 'Tanpa kunci publik'}
          </div>
        </div>

        <div>
          <div className="text-xs uppercase text-slate-400">Kecocokan Anchor</div>
          <div className="text-lg font-bold text-white mt-1">
            {chain?.anchorVerification
              ? chain.anchorVerification.valid
                ? 'COCOK ✓'
                : 'TIDAK COCOK ✕'
              : 'Belum Ada'}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {chain?.latestAnchor ? chain.latestAnchor.provider : 'Jalankan anchor'}
          </div>
        </div>

        <div>
          <div className="text-xs uppercase text-slate-400">Merkle Root Saat Ini</div>
          <code className="text-xs font-mono text-emerald-300 break-all block mt-1">
            {chain?.merkleRoot || '-'}
          </code>
        </div>
      </section>

      {/* Interactive Zero-Trust Verifier */}
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-400">
            Memuat modul verifier kriptografis...
          </div>
        }
      >
        <AuditVerifier recentBlocks={blocksRes.blocks} />
      </Suspense>

      {/* Governance Bundle Zero-Trust Verifier */}
      <GovernanceBundleVerifier />

      {/* External Anchor History */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          Riwayat Anchor Eksternal ({anchors.length})
        </h2>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-3 px-4">Waktu Anchor</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Rentang Blok</th>
                  <th className="py-3 px-4">Merkle Root</th>
                  <th className="py-3 px-4">Referensi Eksternal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {anchors.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Belum ada record anchor eksternal.
                    </td>
                  </tr>
                ) : (
                  anchors.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-xs text-slate-300">
                        {formatDateID(a.anchoredAt)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-xs font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          {a.provider}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">
                        #{a.fromBlockIndex} – #{a.toBlockIndex} ({a.blockCount} blok)
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-emerald-300">
                        {shortHash(a.merkleRoot, 12, 10)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">
                        {a.externalUrl ? (
                          <a
                            href={a.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-emerald-400 hover:underline"
                          >
                            {a.externalRef}
                          </a>
                        ) : (
                          a.externalRef
                        )}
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
