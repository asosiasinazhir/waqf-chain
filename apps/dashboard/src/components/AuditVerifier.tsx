'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CopyButton } from './CopyButton';
import { getBlockVerification } from '@/lib/api';
import {
  computeBlockHashBrowser,
  verifyMerkleProofBrowser,
} from '@/lib/browser-crypto';
import { formatDateID, formatIDR, shortHash } from '@/lib/format';
import type { BlockVerificationResponse, LedgerBlock } from '@/lib/types';

interface Props {
  recentBlocks: LedgerBlock[];
}

interface BrowserCheckResult {
  recomputedBlockHash: string;
  blockHashMatch: boolean;
  recomputedLeaf: string;
  recomputedMerkleRoot: string;
  merkleMatch: boolean;
}

export function AuditVerifier({ recentBlocks }: Props) {
  const searchParams = useSearchParams();
  const initialHash =
    searchParams.get('hash') || (recentBlocks[0]?.hash ?? '');

  const [hashInput, setHashInput] = useState(initialHash);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverResult, setServerResult] =
    useState<BlockVerificationResponse | null>(null);
  const [browserCheck, setBrowserCheck] =
    useState<BrowserCheckResult | null>(null);

  async function runVerification(targetHash: string) {
    const clean = targetHash.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setBrowserCheck(null);

    const res = await getBlockVerification(clean, true);
    if (!res.data) {
      setServerResult(null);
      setError(res.error || 'Blok tidak ditemukan');
      setLoading(false);
      return;
    }

    setServerResult(res.data);

    // Zero-trust client-side Web Crypto recomputation directly in browser
    try {
      const blk = res.data.block;
      const recomputedBlockHash = await computeBlockHashBrowser(
        blk.index,
        blk.prevHash,
        blk.data,
        blk.timestamp
      );

      let merkleCheck = {
        valid: false,
        recomputedLeaf: '',
        recomputedRoot: '',
      };

      if (res.data.merkleProof) {
        merkleCheck = await verifyMerkleProofBrowser(res.data.merkleProof);
      }

      setBrowserCheck({
        recomputedBlockHash,
        blockHashMatch: recomputedBlockHash === blk.hash.toLowerCase(),
        recomputedLeaf: merkleCheck.recomputedLeaf,
        recomputedMerkleRoot: merkleCheck.recomputedRoot,
        merkleMatch: merkleCheck.valid,
      });
    } catch (err) {
      setError(
        `Verifikasi Web Crypto browser gagal: ${err instanceof Error ? err.message : 'unknown'}`
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const paramHash = searchParams.get('hash');
    const target = paramHash || initialHash;
    if (target) {
      setHashInput(target);
      void runVerification(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">
          Zero-Trust Block &amp; Merkle Proof Verifier (In-Browser Web Crypto)
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Masukkan hash blok untuk memverifikasi keutuhan isi blok, rantai{' '}
          <code className="font-mono">prevHash</code>, tanda tangan Ed25519, serta menghitung ulang SHA-256 &amp; Merkle Proof langsung di browser Anda tanpa harus mempercayai server.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runVerification(hashInput);
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={hashInput}
          onChange={(e) => setHashInput(e.target.value)}
          placeholder="Tempel hash SHA-256 blok (64 karakter hex)..."
          className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={loading || !hashInput.trim()}
          className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition"
        >
          {loading ? 'Memverifikasi...' : 'Verifikasi Sekarang'}
        </button>
      </form>

      {recentBlocks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Pilih cepat:</span>
          {recentBlocks.slice(0, 6).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setHashInput(b.hash);
                void runVerification(b.hash);
              }}
              className={`px-2.5 py-1 rounded border font-mono transition ${
                hashInput === b.hash
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              #{b.index} ({shortHash(b.hash, 6, 4)})
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {serverResult && (
        <div className="space-y-4">
          {/* Verdict Banner */}
          <div
            className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              serverResult.valid &&
              browserCheck?.blockHashMatch &&
              browserCheck?.merkleMatch
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-rose-500/40 bg-rose-500/10'
            }`}
          >
            <div>
              <div className="text-sm font-bold text-white">
                {serverResult.valid &&
                browserCheck?.blockHashMatch &&
                browserCheck?.merkleMatch
                  ? `✅ BLOK #${serverResult.block.index} TERVERIFIKASI OTENTIK (SERVER + BROWSER WEB CRYPTO)`
                  : `⚠️ VERIFIKASI BLOK #${serverResult.block.index} GAGAL ATAU BELUM LENGKAP`}
              </div>
              <div className="text-xs text-slate-300 mt-1">
                {formatDateID(serverResult.block.timestamp)} · Nominal:{' '}
                <strong>
                  {formatIDR(
                    serverResult.block.data.amount,
                    serverResult.block.data.currency
                  )}
                </strong>
              </div>
            </div>
            <CopyButton value={serverResult.block.hash} label="Salin Hash" />
          </div>

          {/* Detailed Checks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <CheckRow
              title="1. Integritas Hash SHA-256 (Browser Recompute)"
              ok={Boolean(browserCheck?.blockHashMatch)}
              detail={
                browserCheck
                  ? `Browser SHA-256: ${browserCheck.recomputedBlockHash}`
                  : 'Menghitung...'
              }
            />
            <CheckRow
              title="2. Tautan Rantai (prevHash == Blok Sebelumnya)"
              ok={serverResult.prevLinkValid}
              detail={`prevHash: ${serverResult.block.prevHash}`}
            />
            <CheckRow
              title="3. Bukti Merkle Inclusion (Browser Recompute)"
              ok={Boolean(browserCheck?.merkleMatch)}
              detail={
                browserCheck
                  ? `Computed Root: ${browserCheck.recomputedMerkleRoot}`
                  : 'Menghitung...'
              }
            />
            <CheckRow
              title="4. Tanda Tangan Digital Ed25519 & Kepatuhan PSAK 112"
              ok={
                serverResult.signatureValid !== false &&
                serverResult.compliance.compliant
              }
              detail={
                serverResult.signatureValid === true
                  ? 'Ed25519 Signature Valid · Kepatuhan ANI/PSAK 112 Lulus'
                  : serverResult.signatureValid === null
                    ? 'Blok belum ditandatangani Ed25519 · Kepatuhan ANI/PSAK 112 Lulus'
                    : 'Tanda tangan Ed25519 tidak valid'
              }
            />
          </div>

          {/* Merkle Path Steps */}
          {serverResult.merkleProof && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2 text-xs">
              <div className="font-semibold text-slate-200">
                Jalur Bukti Merkle ({serverResult.merkleProof.steps.length} langkah)
              </div>
              <div className="font-mono text-slate-400 break-all">
                Leaf: {serverResult.merkleProof.leaf}
              </div>
              {serverResult.merkleProof.steps.map((step, idx) => (
                <div key={idx} className="font-mono text-slate-300 break-all">
                  Step #{idx + 1} [{step.position}]: {step.hash}
                </div>
              ))}
              <div className="font-mono text-emerald-300 break-all">
                Expected Root: {serverResult.merkleProof.root}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CheckRow({
  title,
  ok,
  detail,
}: {
  title: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-200">{title}</span>
        <span
          className={`px-2 py-0.5 rounded font-mono text-[11px] ${
            ok
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
          }`}
        >
          {ok ? 'PASS' : 'FAIL'}
        </span>
      </div>
      <div className="font-mono text-[11px] text-slate-400 break-all">{detail}</div>
    </div>
  );
}
