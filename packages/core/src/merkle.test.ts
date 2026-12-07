import { describe, it, expect } from 'vitest';
import { GENESIS_PREV_HASH, computeBlockHash, sha256 } from './crypto.js';
import {
  computeSubLedgerMerkleRoot,
  getMerkleProof,
  getMerkleRoot,
  verifyMerkleProof,
} from './merkle.js';
import type { BlockData, LedgerBlock } from './types.js';

function makeBlocks(n: number): LedgerBlock[] {
  const result: LedgerBlock[] = [];
  let prevHash = GENESIS_PREV_HASH;
  for (let i = 0; i < n; i++) {
    const ts = new Date(Date.UTC(2026, 2, 1, 0, i, 0));
    const data: BlockData = {
      type: 'INCOME',
      programId: 'prog-merkle',
      amount: 500_000 + i * 1000,
      currency: 'IDR',
    };
    const hash = computeBlockHash(i, prevHash, data, ts);
    result.push({ id: `id-${i}`, index: i, prevHash, data, hash, timestamp: ts });
    prevHash = hash;
  }
  return result;
}

describe('merkle tree & proof engine', () => {
  it('handles empty and single-block trees', () => {
    expect(getMerkleRoot([])).toBe(sha256('empty'));
    expect(getMerkleProof([], 'abc')).toBeNull();

    const single = makeBlocks(1);
    const root = getMerkleRoot(single);
    expect(root).toBe(sha256(single[0].hash));

    const proof = getMerkleProof(single, single[0]);
    expect(proof).not.toBeNull();
    expect(proof!.steps).toHaveLength(0);
    expect(verifyMerkleProof(proof!)).toBe(true);
  });

  it('generates and verifies valid Merkle proofs across odd and even tree sizes', () => {
    for (const size of [2, 3, 5, 8]) {
      const blocks = makeBlocks(size);
      const root = getMerkleRoot(blocks);
      for (const blk of blocks) {
        const proof = getMerkleProof(blocks, blk.hash);
        expect(proof).not.toBeNull();
        expect(proof!.root).toBe(root);
        expect(verifyMerkleProof(proof!)).toBe(true);
      }
    }
  });

  it('rejects tampered proof root, blockHash, or sibling steps', () => {
    const blocks = makeBlocks(5);
    const proof = getMerkleProof(blocks, blocks[2])!;
    expect(verifyMerkleProof(proof)).toBe(true);

    expect(
      verifyMerkleProof({ ...proof, root: 'f'.repeat(64) })
    ).toBe(false);

    expect(
      verifyMerkleProof({ ...proof, blockHash: 'e'.repeat(64) })
    ).toBe(false);

    if (proof.steps.length > 0) {
      const badSteps = [...proof.steps];
      badSteps[0] = { ...badSteps[0], hash: '0'.repeat(64) };
      expect(verifyMerkleProof({ ...proof, steps: badSteps })).toBe(false);
    }
  });

  it('computes deterministic sub-ledger Merkle roots for batch settlements', () => {
    expect(computeSubLedgerMerkleRoot([])).toBe(sha256('empty'));
    const root1 = computeSubLedgerMerkleRoot(['tx-1', 'tx-2', 'tx-3']);
    const root2 = computeSubLedgerMerkleRoot(['tx-1', 'tx-2', 'tx-3']);
    const rootDiff = computeSubLedgerMerkleRoot(['tx-1', 'tx-2', 'tx-4']);
    expect(root1).toBe(root2);
    expect(root1).toHaveLength(64);
    expect(root1).not.toBe(rootDiff);
  });
});
