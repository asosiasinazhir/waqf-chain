import { MerkleTree } from 'merkletreejs';
import { sha256 } from './crypto.js';
import type { LedgerBlock } from './types.js';

export function buildMerkleTree(blocks: LedgerBlock[]): MerkleTree {
  const leaves = blocks.map((b) => sha256(b.hash));
  return new MerkleTree(leaves, sha256, { sortPairs: true });
}

export function getMerkleRoot(blocks: LedgerBlock[]): string {
  if (blocks.length === 0) return sha256('empty');
  const tree = buildMerkleTree(blocks);
  return tree.getRoot().toString('hex');
}

export function getMerkleProof(
  blocks: LedgerBlock[],
  targetBlock: LedgerBlock
): string[] | null {
  const tree = buildMerkleTree(blocks);
  const targetLeaf = sha256(targetBlock.hash);
  const proof = tree.getProof(targetLeaf);

  if (!proof || proof.length === 0) return null;
  return proof.map((p) => p.data.toString('hex'));
}
