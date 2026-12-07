import { MerkleTree } from 'merkletreejs';
import { sha256, sha256Buffer } from './crypto.js';
import type { LedgerBlock, MerkleProof, MerkleProofStep } from './types.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/i;

export function buildMerkleTree(blocks: LedgerBlock[]): MerkleTree {
  const leaves = blocks.map((b) => sha256Buffer(b.hash));
  return new MerkleTree(leaves, sha256Buffer, { sortPairs: true });
}

export function getMerkleRoot(blocks: LedgerBlock[]): string {
  if (blocks.length === 0) return sha256('empty');
  if (blocks.length === 1) return sha256(blocks[0].hash);
  const tree = buildMerkleTree(blocks);
  return tree.getRoot().toString('hex');
}

export function getMerkleProof(
  blocks: LedgerBlock[],
  targetBlockOrHash: LedgerBlock | string
): MerkleProof | null {
  const targetHash =
    typeof targetBlockOrHash === 'string'
      ? targetBlockOrHash
      : targetBlockOrHash.hash;

  const target = blocks.find((b) => b.hash === targetHash);
  if (!target) {
    return null;
  }

  const targetLeaf = sha256Buffer(target.hash);
  const root = getMerkleRoot(blocks);

  if (blocks.length === 1) {
    return {
      blockHash: target.hash,
      blockIndex: target.index,
      leaf: targetLeaf.toString('hex'),
      root,
      steps: [],
    };
  }

  const tree = buildMerkleTree(blocks);
  const proof = tree.getProof(targetLeaf);
  const steps: MerkleProofStep[] = proof.map((p) => ({
    position: p.position,
    hash: p.data.toString('hex'),
  }));

  return {
    blockHash: target.hash,
    blockIndex: target.index,
    leaf: targetLeaf.toString('hex'),
    root,
    steps,
  };
}

export function verifyMerkleProof(proof: MerkleProof): boolean {
  if (
    !proof ||
    !HEX_64_REGEX.test(proof.leaf) ||
    !HEX_64_REGEX.test(proof.root) ||
    sha256(proof.blockHash) !== proof.leaf.toLowerCase()
  ) {
    return false;
  }

  let acc: Buffer = Buffer.from(proof.leaf, 'hex');

  for (const step of proof.steps) {
    if (!HEX_64_REGEX.test(step.hash)) {
      return false;
    }
    const sibling = Buffer.from(step.hash, 'hex');
    const pair = Buffer.compare(acc, sibling) <= 0 ? [acc, sibling] : [sibling, acc];
    acc = sha256Buffer(Buffer.concat(pair));
  }

  return acc.toString('hex') === proof.root.toLowerCase();
}

export function computeSubLedgerMerkleRoot(itemHashes: string[]): string {
  if (itemHashes.length === 0) {
    return sha256('empty');
  }

  const leaves = itemHashes.map((h) =>
    HEX_64_REGEX.test(h) ? Buffer.from(h, 'hex') : sha256Buffer(h)
  );

  if (leaves.length === 1) {
    return leaves[0].toString('hex');
  }

  const tree = new MerkleTree(leaves, sha256Buffer, { sortPairs: true });
  return tree.getRoot().toString('hex');
}
