import { describe, it, expect } from 'vitest';
import { sha256, computeBlockHash, verifyBlockIntegrity } from './crypto.js';
import type { BlockData } from './types.js';

describe('crypto engine', () => {
  it('should hash consistently', () => {
    const hash = sha256('test');
    expect(hash).toBe('9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08');
  });

  it('should compute block hash deterministically', () => {
    const data: BlockData = {
      type: 'INCOME',
      programId: 'prog-1',
      amount: 1000000,
      currency: 'IDR',
    };
    const ts = new Date('2026-05-23T00:00:00.000Z');
    const hash1 = computeBlockHash(1, '0000', data, ts);
    const hash2 = computeBlockHash(1, '0000', data, ts);
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
  });

  it('should detect tampered block', () => {
    const data: BlockData = {
      type: 'INCOME',
      programId: 'prog-1',
      amount: 1000000,
      currency: 'IDR',
    };
    const ts = new Date();
    const hash = computeBlockHash(1, '0000', data, ts);

    const block = {
      id: 'test',
      index: 1,
      prevHash: '0000',
      data: { ...data, amount: 2000000 }, // tampered
      hash,
      timestamp: ts,
    };

    expect(verifyBlockIntegrity(block as any)).toBe(false);
  });
});
