import { createHash } from 'node:crypto';
import { canonicalize } from './canonical.js';
import { getMerkleRoot } from './merkle.js';
import type { BlockData, ChainVerification, LedgerBlock } from './types.js';

export const GENESIS_PREV_HASH = '0'.repeat(64);

function toIsoString(timestamp: Date | string): string {
  if (timestamp instanceof Date) {
    return timestamp.toISOString();
  }
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid timestamp value: ${String(timestamp)}`);
  }
  return parsed.toISOString();
}

export function sha256Buffer(input: string | Buffer): Buffer {
  return createHash('sha256').update(input).digest();
}

export function sha256(input: string | Buffer): string {
  return sha256Buffer(input).toString('hex');
}

export function computeBlockHash(
  index: number,
  prevHash: string,
  data: BlockData,
  timestamp: Date | string
): string {
  const payload = canonicalize({
    index,
    prevHash,
    data,
    timestamp: toIsoString(timestamp),
  });
  return sha256(payload);
}

export function verifyBlockIntegrity(block: LedgerBlock): boolean {
  try {
    const expected = computeBlockHash(
      block.index,
      block.prevHash,
      block.data,
      block.timestamp
    );
    return expected === block.hash;
  } catch {
    return false;
  }
}

export function verifyChain(blocks: LedgerBlock[]): ChainVerification {
  const merkleRoot = getMerkleRoot(blocks);

  if (blocks.length === 0) {
    return {
      valid: true,
      totalBlocks: 0,
      merkleRoot,
    };
  }

  const genesis = blocks[0];
  if (genesis.index !== 0) {
    return {
      valid: false,
      brokenAtIndex: genesis.index,
      reason: 'INVALID_GENESIS_INDEX',
      totalBlocks: blocks.length,
      merkleRoot,
    };
  }

  if (genesis.prevHash !== GENESIS_PREV_HASH) {
    return {
      valid: false,
      brokenAtIndex: 0,
      reason: 'INVALID_GENESIS_PREV_HASH',
      expectedHash: GENESIS_PREV_HASH,
      actualHash: genesis.prevHash,
      totalBlocks: blocks.length,
      merkleRoot,
    };
  }

  if (!verifyBlockIntegrity(genesis)) {
    const expectedHash = computeBlockHash(
      genesis.index,
      genesis.prevHash,
      genesis.data,
      genesis.timestamp
    );
    return {
      valid: false,
      brokenAtIndex: 0,
      reason: 'GENESIS_HASH_MISMATCH',
      expectedHash,
      actualHash: genesis.hash,
      totalBlocks: blocks.length,
      merkleRoot,
    };
  }

  for (let i = 1; i < blocks.length; i++) {
    const current = blocks[i];
    const previous = blocks[i - 1];

    if (current.index !== previous.index + 1) {
      return {
        valid: false,
        brokenAtIndex: current.index,
        reason: 'NON_CONTIGUOUS_INDEX',
        totalBlocks: blocks.length,
        merkleRoot,
      };
    }

    if (current.prevHash !== previous.hash) {
      return {
        valid: false,
        brokenAtIndex: current.index,
        reason: 'PREV_HASH_MISMATCH',
        expectedHash: previous.hash,
        actualHash: current.prevHash,
        totalBlocks: blocks.length,
        merkleRoot,
      };
    }

    if (!verifyBlockIntegrity(current)) {
      const expectedHash = computeBlockHash(
        current.index,
        current.prevHash,
        current.data,
        current.timestamp
      );
      return {
        valid: false,
        brokenAtIndex: current.index,
        reason: 'HASH_MISMATCH',
        expectedHash,
        actualHash: current.hash,
        totalBlocks: blocks.length,
        merkleRoot,
      };
    }
  }

  return {
    valid: true,
    totalBlocks: blocks.length,
    merkleRoot,
  };
}
