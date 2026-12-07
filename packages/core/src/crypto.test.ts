import { describe, it, expect } from 'vitest';
import { canonicalize } from './canonical.js';
import {
  GENESIS_PREV_HASH,
  sha256,
  computeBlockHash,
  verifyBlockIntegrity,
  verifyChain,
} from './crypto.js';
import type { BlockData, LedgerBlock } from './types.js';

function makeChain(count: number): LedgerBlock[] {
  const blocks: LedgerBlock[] = [];
  let prevHash = GENESIS_PREV_HASH;
  for (let i = 0; i < count; i++) {
    const timestamp = new Date(Date.UTC(2026, 0, 1 + i, 10, 0, 0));
    const data: BlockData = {
      type: i === 0 ? 'INCOME' : 'YIELD',
      programId: 'prog-1',
      amount: 1_000_000 * (i + 1),
      currency: 'IDR',
      fundAccount: i === 0 ? 'WAKAF_ABADI' : 'HASIL_PENGELOLAAN',
    };
    const hash = computeBlockHash(i, prevHash, data, timestamp);
    blocks.push({
      id: `blk-${i}`,
      index: i,
      prevHash,
      data,
      hash,
      timestamp,
    });
    prevHash = hash;
  }
  return blocks;
}

describe('crypto & canonical engine', () => {
  it('should hash consistently', () => {
    const hash = sha256('test');
    expect(hash).toBe(
      '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08'
    );
  });

  it('produces identical canonical JSON regardless of object key order (PostgreSQL JSONB safety)', () => {
    const a = { z: 1, a: { d: 4, b: 2, u: undefined }, list: [{ y: 2, x: 1 }] };
    const b = { list: [{ x: 1, y: 2 }], a: { b: 2, d: 4 }, z: 1 };
    expect(canonicalize(a)).toBe(canonicalize(b));

    const ts = new Date('2026-05-23T00:00:00.000Z');
    const data1: BlockData = {
      type: 'INCOME',
      programId: 'prog-1',
      amount: 1000000,
      currency: 'IDR',
      metadata: { sourceBank: 'BSI', ref: 'TRX-1' },
    };
    const data2: BlockData = {
      currency: 'IDR',
      amount: 1000000,
      metadata: { ref: 'TRX-1', sourceBank: 'BSI' },
      programId: 'prog-1',
      type: 'INCOME',
    };

    expect(computeBlockHash(0, GENESIS_PREV_HASH, data1, ts)).toBe(
      computeBlockHash(0, GENESIS_PREV_HASH, data2, ts.toISOString())
    );
  });

  it('should detect tampered block content', () => {
    const [genesis] = makeChain(1);
    const tampered: LedgerBlock = {
      ...genesis,
      data: { ...genesis.data, amount: 999_999_999 },
    };
    expect(verifyBlockIntegrity(genesis)).toBe(true);
    expect(verifyBlockIntegrity(tampered)).toBe(false);
  });

  it('verifies empty chain and valid multi-block chain', () => {
    const empty = verifyChain([]);
    expect(empty.valid).toBe(true);
    expect(empty.totalBlocks).toBe(0);

    const chain = makeChain(4);
    const res = verifyChain(chain);
    expect(res.valid).toBe(true);
    expect(res.totalBlocks).toBe(4);
    expect(res.merkleRoot).toHaveLength(64);
  });

  it('detects invalid genesis block index, prevHash, or tampered genesis data', () => {
    const chain = makeChain(3);

    const badIndex = [{ ...chain[0], index: 1 }, ...chain.slice(1)];
    expect(verifyChain(badIndex)).toMatchObject({
      valid: false,
      reason: 'INVALID_GENESIS_INDEX',
    });

    const badGenesisPrev = [{ ...chain[0], prevHash: 'f'.repeat(64) }, ...chain.slice(1)];
    expect(verifyChain(badGenesisPrev)).toMatchObject({
      valid: false,
      brokenAtIndex: 0,
      reason: 'INVALID_GENESIS_PREV_HASH',
    });

    const tamperedGenesis = [
      { ...chain[0], data: { ...chain[0].data, amount: 5 } },
      ...chain.slice(1),
    ];
    expect(verifyChain(tamperedGenesis)).toMatchObject({
      valid: false,
      brokenAtIndex: 0,
      reason: 'GENESIS_HASH_MISMATCH',
    });
  });

  it('detects prevHash mismatch, non-contiguous index, and tampered block payload in chain', () => {
    const chain = makeChain(4);

    const badPrev = [...chain];
    badPrev[2] = { ...badPrev[2], prevHash: 'a'.repeat(64) };
    expect(verifyChain(badPrev)).toMatchObject({
      valid: false,
      brokenAtIndex: 2,
      reason: 'PREV_HASH_MISMATCH',
    });

    const gap = [chain[0], chain[1], chain[3]];
    expect(verifyChain(gap)).toMatchObject({
      valid: false,
      brokenAtIndex: 3,
      reason: 'NON_CONTIGUOUS_INDEX',
    });

    const tamperedMid = [...chain];
    tamperedMid[2] = {
      ...tamperedMid[2],
      data: { ...tamperedMid[2].data, amount: 12345 },
    };
    expect(verifyChain(tamperedMid)).toMatchObject({
      valid: false,
      brokenAtIndex: 2,
      reason: 'HASH_MISMATCH',
    });
  });
});
