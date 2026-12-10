import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sha256 } from './crypto.js';
import {
  computeGovernanceBundleDigest,
  computeGovernanceEntryRecordHash,
  verifyGovernanceAnchorBundle,
  type WaqfGovernanceAnchorBundle,
} from './governance.js';
import { computeSubLedgerMerkleRoot } from './merkle.js';

interface BrowserCryptoModule {
  computeSubLedgerMerkleRootBrowser: (itemHashes: string[]) => Promise<string>;
  computeGovernanceBundleDigestBrowser: (
    bundle: Omit<WaqfGovernanceAnchorBundle, 'bundle_digest'>
  ) => Promise<string>;
  verifyGovernanceBundleBrowser: (
    bundle: WaqfGovernanceAnchorBundle
  ) => Promise<ReturnType<typeof verifyGovernanceAnchorBundle>>;
  buildSampleGovernanceBundleBrowser: () => Promise<WaqfGovernanceAnchorBundle>;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BROWSER_CRYPTO_MODULE_PATH = path.resolve(
  HERE,
  '../../../apps/dashboard/src/lib/browser-crypto.ts'
);

async function loadBrowserCrypto(): Promise<BrowserCryptoModule> {
  return (await import(BROWSER_CRYPTO_MODULE_PATH)) as BrowserCryptoModule;
}

const SHARED_MERKLE_VECTORS: Array<{ n: number; expectedRoot: string }> = [
  { n: 0, expectedRoot: '2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d' },
  { n: 1, expectedRoot: '0297e5cfd9bd9c73a9935e749ae749d131ad3c5e0163bd562d3dc5d083b12fbc' },
  { n: 2, expectedRoot: '32b096fec2755d219e635723e83fa9a289e822236559004eeaa6754dc02b5825' },
  { n: 3, expectedRoot: 'e81e0b7d6a89f32e8b27c0353a05991aefd0b9a9422d259920aebde38790b29a' },
  { n: 5, expectedRoot: '37bca5d6654f9fe1c73f1ce4b00743ed39dc6d9268c2503b10813b9423467a96' },
];

describe('dashboard Web Crypto parity with packages/core governance verifier', () => {
  it('matches all 5 shared SHA-256 sorted-pair Merkle vectors', async () => {
    const { computeSubLedgerMerkleRootBrowser } = await loadBrowserCrypto();

    for (const vec of SHARED_MERKLE_VECTORS) {
      const leaves = Array.from({ length: vec.n }, (_, i) => sha256(`rec-${i}`));
      const browserRoot = await computeSubLedgerMerkleRootBrowser(leaves);
      const coreRoot = computeSubLedgerMerkleRoot(leaves);

      expect(browserRoot).toBe(vec.expectedRoot);
      expect(coreRoot).toBe(vec.expectedRoot);
    }
  });

  it('produces identical digest and PASS result between browser demo builder and core verifier', async () => {
    const {
      buildSampleGovernanceBundleBrowser,
      computeGovernanceBundleDigestBrowser,
      verifyGovernanceBundleBrowser,
    } = await loadBrowserCrypto();

    const sample = await buildSampleGovernanceBundleBrowser();
    const browserDigest = await computeGovernanceBundleDigestBrowser(sample);
    const coreDigest = computeGovernanceBundleDigest(sample);
    expect(browserDigest).toBe(coreDigest);
    expect(sample.bundle_digest).toBe(coreDigest);

    const browserResult = await verifyGovernanceBundleBrowser(sample);
    const coreResult = verifyGovernanceAnchorBundle(sample);

    expect(browserResult).toEqual(coreResult);
    expect(browserResult.valid).toBe(true);
    expect(browserResult.errors).toEqual([]);
  });

  it('detects identical error codes on tampered policy, frozen stage, and compact JS entries', async () => {
    const { buildSampleGovernanceBundleBrowser, verifyGovernanceBundleBrowser } =
      await loadBrowserCrypto();

    const base = await buildSampleGovernanceBundleBrowser();

    const invalidPolicyBundle: WaqfGovernanceAnchorBundle = structuredClone(base);
    invalidPolicyBundle.policy_snapshot.max_nazhir_share_ratio = 0.12;
    invalidPolicyBundle.policy_snapshot.require_full_mdr_subsidy = false;
    invalidPolicyBundle.entries[1] = {
      ...invalidPolicyBundle.entries[1],
      status: 'ok',
    };
    const invalidPolicyBrowser = await verifyGovernanceBundleBrowser(invalidPolicyBundle);
    const invalidPolicyCore = verifyGovernanceAnchorBundle(invalidPolicyBundle);

    expect(invalidPolicyBrowser.valid).toBe(false);
    expect(invalidPolicyBrowser.errors.map((e) => e.code)).toEqual(
      invalidPolicyCore.errors.map((e) => e.code)
    );
    expect(invalidPolicyBrowser.errors.map((e) => e.code)).toContain(
      'NAZHIR_SHARE_RATIO_EXCEEDED'
    );
    expect(invalidPolicyBrowser.errors.map((e) => e.code)).toContain(
      'MDR_SUBSIDY_NOT_REQUIRED'
    );
    expect(invalidPolicyBrowser.errors.map((e) => e.code)).toContain(
      'FROZEN_STAGE_EXECUTION_VIOLATION'
    );

    // Compact JS canonical entry hash compatibility + tampered Merkle/digest check
    const compactBundle: WaqfGovernanceAnchorBundle = structuredClone(base);
    const firstCompactHash = computeGovernanceEntryRecordHash(compactBundle.entries[0], 'compact');
    compactBundle.entries[0].record_hash = firstCompactHash;
    compactBundle.entries[1].prev_hash = firstCompactHash;
    compactBundle.entries[1].record_hash = computeGovernanceEntryRecordHash(
      compactBundle.entries[1],
      'compact'
    );
    compactBundle.entries[2].prev_hash = compactBundle.entries[1].record_hash;
    compactBundle.entries[2].record_hash = computeGovernanceEntryRecordHash(
      compactBundle.entries[2],
      'compact'
    );
    compactBundle.head_record_hash = compactBundle.entries[2].record_hash;
    // Leave sub_ledger_merkle_root and bundle_digest stale to confirm both flag the same errors
    const staleBrowser = await verifyGovernanceBundleBrowser(compactBundle);
    const staleCore = verifyGovernanceAnchorBundle(compactBundle);
    expect(staleBrowser.errors.map((e) => e.code)).toEqual(
      staleCore.errors.map((e) => e.code)
    );
    expect(staleBrowser.errors.map((e) => e.code)).toEqual([
      'SUB_LEDGER_MERKLE_MISMATCH',
      'BUNDLE_DIGEST_MISMATCH',
    ]);
  });
});
