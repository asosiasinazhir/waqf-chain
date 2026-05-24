import { createHash } from 'crypto';
import type { BlockData, LedgerBlock } from './types.js';

export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function computeBlockHash(
  index: number,
  prevHash: string,
  data: BlockData,
  timestamp: Date
): string {
  const payload = JSON.stringify({
    index,
    prevHash,
    data,
    timestamp: timestamp.toISOString(),
  });
  return sha256(payload);
}

export function verifyBlockIntegrity(block: LedgerBlock): boolean {
  const expected = computeBlockHash(
    block.index,
    block.prevHash,
    block.data,
    block.timestamp
  );
  return expected === block.hash;
}

export function verifyChain(blocks: LedgerBlock[]): ChainVerification {
  for (let i = 1; i < blocks.length; i++) {
    const current = blocks[i];
    const previous = blocks[i - 1];

    if (current.prevHash !== previous.hash) {
      return {
        valid: false,
        brokenAtIndex: i,
        expectedHash: previous.hash,
        actualHash: current.prevHash,
        totalBlocks: blocks.length,
      };
    }

    if (!verifyBlockIntegrity(current)) {
      return {
        valid: false,
        brokenAtIndex: i,
        totalBlocks: blocks.length,
      };
    }
  }

  return { valid: true, totalBlocks: blocks.length };
}
