'use client';

import { useRef, useState } from 'react';
import { CopyButton } from './CopyButton';
import { verifyGovernanceBundleApi } from '@/lib/api';
import {
  buildSampleGovernanceBundleBrowser,
  GOVERNANCE_MAX_NAZHIR_SHARE_RATIO,
  verifyGovernanceBundleBrowser,
} from '@/lib/browser-crypto';
import { shortHash } from '@/lib/format';
import type {
  GovernanceVerificationResult,
  WaqfGovernanceAnchorBundle,
} from '@/lib/types';

interface ApiCheckState {
  checked: boolean;
  reachable: boolean;
  httpStatus: number;
  matchesBrowser: boolean | null;
  result: GovernanceVerificationResult | null;
  message: string;
}

const FROZEN_STAGE_VIOLATION_CODE = 'FROZEN_STAGE_EXECUTION_VIOLATION';
const CHAIN_ERROR_CODES = [
  'INVALID_CONTRACT',
  'MISSING_BUNDLE_ID',
  'MISSING_NODE_ID',
  'INVALID_GENESIS_HASH',
  'ENTRY_COUNT_MISMATCH',
  'NON_SEQUENTIAL_ENTRY_INDEX',
  'INVALID_ENTRY_HASH',
  'ENTRY_PREV_HASH_MISMATCH',
  'ENTRY_RECORD_HASH_MISMATCH',
  'INVALID_HEAD_RECORD_HASH',
  'HEAD_RECORD_HASH_MISMATCH',
];
const DIGEST_ERROR_CODES = [
  'SUB_LEDGER_MERKLE_MISMATCH',
  'BUNDLE_DIGEST_MISMATCH',
];
const UU41_ERROR_CODES = [
  'NAZHIR_SHARE_RATIO_EXCEEDED',
  'MDR_SUBSIDY_NOT_REQUIRED',
];

export function GovernanceBundleVerifier() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawJson, setRawJson] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [apiChecking, setApiChecking] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedBundle, setParsedBundle] = useState<WaqfGovernanceAnchorBundle | null>(null);
  const [browserResult, setBrowserResult] = useState<GovernanceVerificationResult | null>(null);
  const [apiState, setApiState] = useState<ApiCheckState | null>(null);

  async function verifyRawJson(inputText: string) {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setParseError('Tempel payload JSON bundle atau muat contoh demo terlebih dahulu.');
      setParsedBundle(null);
      setBrowserResult(null);
      setApiState(null);
      return;
    }

    setVerifying(true);
    setParseError(null);
    setApiState(null);

    try {
      const parsed = JSON.parse(trimmed) as WaqfGovernanceAnchorBundle;
      const result = await verifyGovernanceBundleBrowser(parsed);
      setParsedBundle(parsed);
      setBrowserResult(result);
    } catch (err) {
      setParsedBundle(null);
      setBrowserResult(null);
      setParseError(
        err instanceof Error
          ? `Gagal mem-parse atau memverifikasi JSON: ${err.message}`
          : 'JSON bundle tidak valid.'
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleLoadSample() {
    setVerifying(true);
    setParseError(null);
    setApiState(null);
    try {
      const sample = await buildSampleGovernanceBundleBrowser();
      const formatted = JSON.stringify(sample, null, 2);
      setRawJson(formatted);
      const result = await verifyGovernanceBundleBrowser(sample);
      setParsedBundle(sample);
      setBrowserResult(result);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? `Gagal membuat bundle demo: ${err.message}`
          : 'Gagal membuat bundle demo.'
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawJson(content);
      await verifyRawJson(content);
    } finally {
      event.target.value = '';
    }
  }

  async function handleApiCrossCheck() {
    let targetBundle = parsedBundle;
    let currentBrowser = browserResult;
    if (!targetBundle) {
      if (!rawJson.trim()) {
        setParseError('Masukkan JSON bundle sebelum menjalankan cross-check API.');
        return;
      }
      try {
        targetBundle = JSON.parse(rawJson.trim()) as WaqfGovernanceAnchorBundle;
        currentBrowser = await verifyGovernanceBundleBrowser(targetBundle);
        setParsedBundle(targetBundle);
        setBrowserResult(currentBrowser);
        setParseError(null);
      } catch (err) {
        setParseError(
          err instanceof Error ? `JSON tidak valid: ${err.message}` : 'JSON tidak valid.'
        );
        return;
      }
    }

    setApiChecking(true);
    const apiRes = await verifyGovernanceBundleApi(targetBundle, true);
    if (!apiRes.reachable) {
      setApiState({
        checked: true,
        reachable: false,
        httpStatus: apiRes.httpStatus,
        matchesBrowser: null,
        result: null,
        message: `Backend API offline (${apiRes.error || 'tidak terjangkau'}) — verifikasi Web Crypto browser tetap otoritatif.`,
      });
      setApiChecking(false);
      return;
    }

    const serverValid = apiRes.data?.valid ?? null;
    const matchesBrowser =
      serverValid !== null && currentBrowser !== null
        ? serverValid === currentBrowser.valid &&
          apiRes.data?.subLedgerMerkleRoot === currentBrowser.subLedgerMerkleRoot &&
          apiRes.data?.bundleDigest === currentBrowser.bundleDigest
        : null;

    setApiState({
      checked: true,
      reachable: true,
      httpStatus: apiRes.httpStatus,
      matchesBrowser,
      result: apiRes.data,
      message: apiRes.data
        ? apiRes.data.valid
          ? `API POST /api/v1/governance/verify-bundle HTTP ${apiRes.httpStatus}: VALID (${matchesBrowser ? 'konsisten 100% dengan Web Crypto browser' : 'terverifikasi'})`
          : `API POST /api/v1/governance/verify-bundle HTTP ${apiRes.httpStatus}: INVALID (${apiRes.data.errors.length} isu terdeteksi)`
        : apiRes.error || `HTTP ${apiRes.httpStatus}`,
    });
    setApiChecking(false);
  }

  const errorCodes = new Set((browserResult?.errors ?? []).map((e) => e.code));
  const chainOk =
    Boolean(browserResult) &&
    !CHAIN_ERROR_CODES.some((code) => errorCodes.has(code));
  const digestOk =
    Boolean(browserResult) &&
    !DIGEST_ERROR_CODES.some((code) => errorCodes.has(code));
  const uu41Ok =
    Boolean(browserResult) &&
    !UU41_ERROR_CODES.some((code) => errorCodes.has(code));
  const policyEpochOk =
    Boolean(browserResult) &&
    !errorCodes.has('INVALID_POLICY_EPOCH') &&
    !errorCodes.has('INVALID_POLICY_HASH') &&
    !errorCodes.has(FROZEN_STAGE_VIOLATION_CODE);

  const policy = parsedBundle?.policy_snapshot;
  const entries = Array.isArray(parsedBundle?.entries) ? parsedBundle.entries : [];

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 mb-2">
            waqf-governance-anchor-v1 · Zero-Trust Web Crypto
          </div>
          <h2 className="text-lg font-bold text-white">
            Verifikator Governance Bundle (Runtime Policy Epoch &amp; Merkle SHA-256)
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Tempel atau unggah bundel audit <code className="font-mono text-slate-300">waqf-governance-anchor-v1</code>{' '}
            dari <code className="font-mono text-slate-300">waqf-agentic-workflow</code> untuk memverifikasi rantai{' '}
            <code className="font-mono text-slate-300">record_hash</code>,{' '}
            <code className="font-mono text-slate-300">sub_ledger_merkle_root</code>,{' '}
            <code className="font-mono text-slate-300">bundle_digest</code>, batas hak Nazhir UU No. 41/2004 (&le; 10%),
            subsidi penuh MDR 100%, serta kepatuhan <code className="font-mono text-slate-300">frozen_stages</code> langsung di browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleLoadSample()}
            disabled={verifying}
            className="px-3.5 py-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 disabled:opacity-50 text-cyan-200 text-xs font-semibold transition"
          >
            Muat Contoh Bundle Valid
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={verifying}
            className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold transition"
          >
            Unggah File JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verifyRawJson(rawJson);
        }}
        className="space-y-3"
      >
        <textarea
          rows={7}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder='Tempel JSON waqf-governance-anchor-v1 di sini, atau klik "Muat Contoh Bundle Valid"...'
          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={verifying || !rawJson.trim()}
            className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition"
          >
            {verifying ? 'Menghitung SHA-256...' : 'Verifikasi di Browser (Web Crypto)'}
          </button>

          <button
            type="button"
            onClick={() => void handleApiCrossCheck()}
            disabled={verifying || apiChecking || !rawJson.trim()}
            className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 disabled:opacity-50 text-slate-200 font-medium text-sm transition"
          >
            {apiChecking ? 'Menghubungi API...' : 'Cross-Check API Backend (Opsional)'}
          </button>

          {rawJson.trim() && (
            <button
              type="button"
              onClick={() => {
                setRawJson('');
                setParsedBundle(null);
                setBrowserResult(null);
                setParseError(null);
                setApiState(null);
              }}
              className="px-3 py-2 text-xs text-slate-400 hover:text-slate-200 transition"
            >
              Bersihkan
            </button>
          )}
        </div>
      </form>

      {parseError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {parseError}
        </div>
      )}

      {browserResult && (
        <div className="space-y-4">
          {/* Verdict Banner */}
          <div
            className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              browserResult.valid
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-rose-500/40 bg-rose-500/10'
            }`}
          >
            <div>
              <div className="text-sm font-bold text-white">
                {browserResult.valid
                  ? `✅ GOVERNANCE BUNDLE TERVERIFIKASI OTENTIK (${browserResult.bundleId})`
                  : `⚠️ GOVERNANCE BUNDLE TIDAK VALID (${browserResult.errors.length} pelanggaran ditemukan)`}
              </div>
              <div className="text-xs text-slate-300 mt-1">
                Node: <span className="font-mono">{browserResult.nodeId || '-'}</span> · Policy Epoch:{' '}
                <strong className="font-mono">EP-{browserResult.policyEpoch}</strong> · Entri Audit:{' '}
                <strong>{browserResult.entryCount}</strong>
              </div>
            </div>
            {browserResult.bundleDigest && (
              <CopyButton value={browserResult.bundleDigest} label="Salin Bundle Digest" />
            )}
          </div>

          {apiState && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                !apiState.reachable
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : apiState.result?.valid
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              {apiState.message}
            </div>
          )}

          {/* Cryptographic Fingerprints */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Policy Epoch</div>
              <div className="text-base font-bold font-mono text-cyan-300 mt-1">
                EP-{browserResult.policyEpoch}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 truncate" title={policy?.policy_hash || ''}>
                policy_hash: {policy?.policy_hash ? shortHash(policy.policy_hash, 8, 6) : '-'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Sub-Ledger Merkle Root</div>
              <div className="font-mono text-emerald-300 break-all mt-1">
                {shortHash(browserResult.subLedgerMerkleRoot, 12, 10)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {browserResult.entryCount} leaf terurut (SHA-256)
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Bundle Digest</div>
              <div className="font-mono text-slate-200 break-all mt-1">
                {browserResult.bundleDigest ? shortHash(browserResult.bundleDigest, 12, 10) : '-'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Head: {browserResult.headRecordHash ? shortHash(browserResult.headRecordHash, 8, 6) : '-'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Parameter UU 41/2004</div>
              <div className="font-mono text-slate-200 mt-1">
                Nazhir &le; {((policy?.max_nazhir_share_ratio ?? 0) * 100).toFixed(1)}% (maks{' '}
                {(GOVERNANCE_MAX_NAZHIR_SHARE_RATIO * 100).toFixed(0)}%)
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Subsidi MDR: {policy?.require_full_mdr_subsidy ? 'Wajib 100%' : 'Tidak Aktif'}
              </div>
            </div>
          </div>

          {/* Detailed Zero-Trust Checks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <GovernanceCheckCard
              title="1. Rantai Audit record_hash & prev_hash"
              ok={chainOk}
              detail={`genesis_hash nol 64-hex -> ${browserResult.entryCount} entri -> head_record_hash (${shortHash(browserResult.headRecordHash || '-', 10, 8)})`}
            />
            <GovernanceCheckCard
              title="2. Merkle Root & Bundle Digest (Browser Recompute)"
              ok={digestOk}
              detail={`Computed Merkle Root: ${browserResult.subLedgerMerkleRoot}`}
            />
            <GovernanceCheckCard
              title="3. Perlindungan Pokok Wakaf UU No. 41/2004 & MDR 100%"
              ok={uu41Ok}
              detail={`max_nazhir_share_ratio=${policy?.max_nazhir_share_ratio ?? '-'} · require_full_mdr_subsidy=${String(policy?.require_full_mdr_subsidy ?? false)} · block_odoo_mutations=${String(policy?.block_odoo_mutations ?? false)}`}
            />
            <GovernanceCheckCard
              title="4. Policy Epoch PEP & Kepatuhan Tahap Terbeku"
              ok={policyEpochOk}
              detail={`frozen_stages: ${(policy?.frozen_stages ?? []).length > 0 ? policy?.frozen_stages.join(', ') : '(kosong)'}`}
            />
          </div>

          {/* Errors List (if any) */}
          {browserResult.errors.length > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-slate-950 p-4 space-y-2 text-xs">
              <div className="font-semibold text-rose-300">
                Daftar Pelanggaran Integritas ({browserResult.errors.length})
              </div>
              <div className="space-y-1.5">
                {browserResult.errors.map((issue, idx) => (
                  <div
                    key={`${issue.code}-${idx}`}
                    className="rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-2 font-mono text-rose-200"
                  >
                    <span className="font-bold">[{issue.code}]</span>
                    {issue.entryIndex !== undefined ? ` (entri #${issue.entryIndex})` : ''}:{' '}
                    {issue.message}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Entries Table */}
          {entries.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-200">
                Rincian Entri Governance ({entries.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 border-b border-slate-800 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Stage</th>
                      <th className="py-2.5 px-3">Node</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Epoch</th>
                      <th className="py-2.5 px-3">Decision</th>
                      <th className="py-2.5 px-3">Record Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {entries.map((entry, idx) => {
                      const statusLower = String(entry.status || '').toLowerCase();
                      const statusBadge =
                        statusLower === 'ok' || statusLower === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : statusLower === 'blocked'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-slate-800 text-slate-300 border-slate-700';
                      return (
                        <tr key={`${entry.index}-${idx}`} className="hover:bg-slate-900/60">
                          <td className="py-2 px-3 font-mono text-slate-300">#{entry.index}</td>
                          <td className="py-2 px-3 font-mono text-slate-200">{entry.stage}</td>
                          <td className="py-2 px-3 font-mono text-slate-400">{entry.node}</td>
                          <td className="py-2 px-3">
                            <span className={`px-2 py-0.5 rounded border font-mono text-[11px] ${statusBadge}`}>
                              {entry.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-cyan-300">
                            {entry.policy_epoch ?? '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-300">
                            {entry.decision || '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-emerald-300">
                            {entry.record_hash ? shortHash(entry.record_hash, 10, 8) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function GovernanceCheckCard({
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
