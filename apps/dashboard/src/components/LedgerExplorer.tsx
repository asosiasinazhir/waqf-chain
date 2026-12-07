'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CopyButton } from './CopyButton';
import { getBlocks } from '@/lib/api';
import {
  blockTypeBadge,
  formatDateID,
  formatIDR,
  fundAccountLabel,
  shortHash,
} from '@/lib/format';
import type { LedgerBlock, ProgramItem } from '@/lib/types';

interface Props {
  initialBlocks: LedgerBlock[];
  initialTotal: number;
  programs: ProgramItem[];
}

const PAGE_SIZE = 15;

export function LedgerExplorer({ initialBlocks, initialTotal, programs }: Props) {
  const [blocks, setBlocks] = useState<LedgerBlock[]>(initialBlocks);
  const [total, setTotal] = useState(initialTotal);
  const [type, setType] = useState('');
  const [fundAccount, setFundAccount] = useState('');
  const [programId, setProgramId] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<LedgerBlock | null>(null);

  const programNameMap = new Map(programs.map((p) => [p.id, p.name]));

  async function fetchFiltered(nextOffset: number) {
    setLoading(true);
    const res = await getBlocks(
      {
        limit: PAGE_SIZE,
        offset: nextOffset,
        type: type || undefined,
        fundAccount: fundAccount || undefined,
        programId: programId || undefined,
        q: query.trim() || undefined,
      },
      true
    );
    setBlocks(res.blocks);
    setTotal(res.total);
    setOffset(nextOffset);
    setLoading(false);
  }

  useEffect(() => {
    void fetchFiltered(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, fundAccount, programId]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchFiltered(0);
        }}
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari hash / prevHash..."
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
        >
          <option value="">Semua Jenis Transaksi</option>
          <option value="INCOME">Penerimaan Wakaf (INCOME)</option>
          <option value="BATCH_SETTLEMENT">Batch Settlement</option>
          <option value="MDR_SUBSIDY">Talangan MDR</option>
          <option value="YIELD">Hasil Pengelolaan (YIELD)</option>
          <option value="ALLOCATION">Penyaluran (ALLOCATION)</option>
          <option value="EXPENSE">Operasional Nazhir (EXPENSE)</option>
          <option value="CORRECTION">Koreksi (CORRECTION)</option>
        </select>

        <select
          value={fundAccount}
          onChange={(e) => setFundAccount(e.target.value)}
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
        >
          <option value="">Semua Akun Akad</option>
          <option value="WAKAF_ABADI">Pokok Wakaf Abadi</option>
          <option value="WAKAF_TEMPORER">Pokok Wakaf Temporer</option>
          <option value="HASIL_PENGELOLAAN">Hasil Pengelolaan</option>
          <option value="OPERASIONAL_NAZHIR">Hak Operasional Nazhir</option>
          <option value="INFAK_TALANGAN">Infak Talangan MDR</option>
        </select>

        <select
          value={programId}
          onChange={(e) => setProgramId(e.target.value)}
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
        >
          <option value="">Semua Program</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-4 py-2 transition"
        >
          {loading ? 'Memuat...' : 'Cari'}
        </button>
      </form>

      {/* Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-3 px-4">Indeks</th>
                <th className="py-3 px-4">Jenis &amp; Akad</th>
                <th className="py-3 px-4">Program &amp; Keterangan</th>
                <th className="py-3 px-4 text-right">Nominal</th>
                <th className="py-3 px-4">Hash Blok</th>
                <th className="py-3 px-4 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {blocks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Tidak ada blok yang sesuai filter.
                  </td>
                </tr>
              ) : (
                blocks.map((blk) => {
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
                      <td className="py-3 px-4 max-w-sm">
                        <div className="text-xs text-emerald-300/90 font-medium">
                          {programNameMap.get(blk.data.programId) || blk.data.programId}
                        </div>
                        <div className="text-slate-200 truncate">
                          {blk.data.description || blk.data.source || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateID(blk.timestamp)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-white whitespace-nowrap">
                        {formatIDR(blk.data.amount, blk.data.currency)}
                      </td>
                      <td className="py-3 px-4">
                        <code className="text-xs font-mono text-slate-300">
                          {shortHash(blk.hash)}
                        </code>
                        {blk.signature && (
                          <div className="text-[10px] font-mono text-cyan-400 mt-0.5">
                            Ed25519 Signed
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelected(blk)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition"
                        >
                          Payload
                        </button>
                        <Link
                          href={`/audit?hash=${encodeURIComponent(blk.hash)}`}
                          className="inline-block px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs text-emerald-300 transition"
                        >
                          Verifikasi
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div>
            Menampilkan {blocks.length} dari {total} blok (Halaman {currentPage} / {totalPages})
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset === 0 || loading}
              onClick={() => void fetchFiltered(Math.max(0, offset - PAGE_SIZE))}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={offset + PAGE_SIZE >= total || loading}
              onClick={() => void fetchFiltered(offset + PAGE_SIZE)}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* Inline Detail Drawer */}
      {selected && (
        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white">
                Detail Kriptografis Blok #{selected.index}
              </h3>
              <p className="text-xs text-slate-400">{formatDateID(selected.timestamp)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/audit?hash=${encodeURIComponent(selected.hash)}`}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold"
              >
                Buka Verifier →
              </Link>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
              <div className="flex justify-between items-center mb-1 text-slate-400">
                <span>Block Hash</span>
                <CopyButton value={selected.hash} />
              </div>
              <code className="font-mono text-emerald-300 break-all">{selected.hash}</code>
            </div>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
              <div className="flex justify-between items-center mb-1 text-slate-400">
                <span>Previous Hash</span>
                <CopyButton value={selected.prevHash} />
              </div>
              <code className="font-mono text-slate-300 break-all">{selected.prevHash}</code>
            </div>
          </div>

          {selected.data.ikrar && (
            <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/20 p-4 text-xs space-y-1">
              <div className="font-semibold text-emerald-300">Metadata Ikrar Wakif (Anti-Unidentified Deposit)</div>
              <div className="text-slate-300">
                Wakif: <strong>{selected.data.ikrar.wakifName}</strong> · Akad:{' '}
                <code className="font-mono">{selected.data.ikrar.akadType}</code> · AIW/SWU:{' '}
                <code className="font-mono">{selected.data.ikrar.aiwNumber || '-'}</code>
              </div>
            </div>
          )}

          {selected.data.mdrIntegrity && (
            <div className="rounded-lg bg-teal-500/5 border border-teal-500/20 p-4 text-xs space-y-1">
              <div className="font-semibold text-teal-300">Jaminan Keutuhan Pokok 100% (Talangan MDR)</div>
              <div className="text-slate-300">
                Nominal Bruto: <strong>{formatIDR(selected.data.mdrIntegrity.grossAmount)}</strong> · Biaya Gateway:{' '}
                {formatIDR(selected.data.mdrIntegrity.gatewayFee)} · Subsidi ({selected.data.mdrIntegrity.subsidySourceAccount}):{' '}
                {formatIDR(selected.data.mdrIntegrity.subsidyAmount)} · Pokok Masuk:{' '}
                <strong className="text-emerald-300">{formatIDR(selected.data.mdrIntegrity.netPrincipalAmount)}</strong>
              </div>
            </div>
          )}

          {selected.data.batchSettlement && (
            <div className="rounded-lg bg-cyan-500/5 border border-cyan-500/20 p-4 text-xs space-y-1">
              <div className="font-semibold text-cyan-300">Sub-Ledger Hash Batch Settlement</div>
              <div className="text-slate-300">
                Batch ID: <code className="font-mono">{selected.data.batchSettlement.batchId}</code> · Bank Ref:{' '}
                <code className="font-mono">{selected.data.batchSettlement.bankReference}</code> ·{' '}
                {selected.data.batchSettlement.itemCount} transaksi mikro
              </div>
              <div className="text-slate-400 font-mono break-all">
                Sub-Ledger Merkle Root: {selected.data.batchSettlement.subLedgerMerkleRoot}
              </div>
            </div>
          )}

          <div className="rounded-lg bg-slate-950 border border-slate-800 p-4">
            <div className="text-xs text-slate-400 mb-2">Raw JSON Payload</div>
            <pre className="text-xs font-mono text-slate-200 overflow-x-auto">
              {JSON.stringify(selected.data, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
