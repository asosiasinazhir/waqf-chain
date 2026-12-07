import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GENESIS_PREV_HASH, computeBlockHash, type LedgerBlock } from '@waqf/core';
import {
  FileAnchorProvider,
  GitHubAnchorProvider,
  PolygonAnchorProvider,
  buildAnchorPayload,
  createAnchorProvider,
  verifyAnchorAgainstBlocks,
} from './index.js';

function makeChain(n: number): LedgerBlock[] {
  const blocks: LedgerBlock[] = [];
  let prev = GENESIS_PREV_HASH;
  for (let i = 0; i < n; i++) {
    const ts = new Date(Date.UTC(2026, 4, 1 + i));
    const data = {
      type: 'INCOME' as const,
      programId: 'prog-1',
      amount: 1_000_000,
      currency: 'IDR',
    };
    const hash = computeBlockHash(i, prev, data, ts);
    blocks.push({ id: `b-${i}`, index: i, prevHash: prev, data, hash, timestamp: ts });
    prev = hash;
  }
  return blocks;
}

describe('@waqf/anchor', () => {
  it('writes and reads back anchor records using FileAnchorProvider', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'waqf-anchor-'));
    try {
      const filePath = join(dir, 'nested', 'anchors.jsonl');
      const provider = new FileAnchorProvider(filePath);
      const blocks = makeChain(3);
      const payload = buildAnchorPayload('ani-demo', blocks);

      const res = await provider.anchor(payload);
      expect(res.provider).toBe('FILE');
      expect(res.externalRef).toMatch(/^file:[0-9a-f]{24}$/);

      const latest = await provider.readLatest();
      expect(latest?.merkleRoot).toBe(payload.merkleRoot);
      expect(latest?.blockCount).toBe(3);

      expect(verifyAnchorAgainstBlocks(blocks, payload).valid).toBe(true);

      const tampered = [...blocks];
      tampered[1] = { ...tampered[1], hash: 'f'.repeat(64) };
      expect(verifyAnchorAgainstBlocks(tampered, payload).valid).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('commits anchor JSON via GitHubAnchorProvider using REST API', async () => {
    const blocks = makeChain(2);
    const payload = buildAnchorPayload('ani-demo', blocks);
    const calls: string[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push(`${init?.method || 'GET'} ${url}`);
      if (init?.method === 'GET') {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          commit: { sha: 'commit-sha-123' },
          content: {
            html_url: 'https://github.com/asosiasinazhir/waqf-ledger-anchors/blob/main/anchors/file.json',
          },
        }),
        { status: 201 }
      );
    };

    const gh = new GitHubAnchorProvider({
      token: 'test-token',
      owner: 'asosiasinazhir',
      repo: 'waqf-ledger-anchors',
      fetchFn: mockFetch,
    });

    const result = await gh.anchor(payload);
    expect(result.provider).toBe('GITHUB');
    expect(result.externalRef).toBe('commit-sha-123');
    expect(result.externalUrl).toContain('github.com');
    expect(calls).toHaveLength(2);
  });

  it('encodes calldata, verifies receipt via mocked RPC, and errors clearly if key missing', async () => {
    const blocks = makeChain(2);
    const payload = buildAnchorPayload('ani-demo', blocks);
    const expectedCalldata = `0x57415146${payload.merkleRoot}`;

    const mockFetch: typeof fetch = async (_input, init) => {
      const req = JSON.parse(String(init?.body));
      if (req.method === 'eth_getTransactionReceipt') {
        return new Response(
          JSON.stringify({ result: { status: '0x1', blockNumber: '0x100' } }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ result: { input: expectedCalldata } }),
        { status: 200 }
      );
    };

    const poly = new PolygonAnchorProvider({
      rpcUrl: 'https://polygon-rpc.example',
      fetchFn: mockFetch,
    });
    expect(poly.encodeAnchorCalldata(payload.merkleRoot)).toBe(expectedCalldata);

    const check = await poly.verifyTransactionReceipt('0xtx123', payload.merkleRoot);
    expect(check.confirmed).toBe(true);
    expect(check.calldataMatched).toBe(true);

    await expect(poly.anchor(payload)).rejects.toThrow(/POLYGON_ANCHOR_PRIVATE_KEY/);

    expect(createAnchorProvider({ mode: 'file', filePath: '/tmp/x.jsonl' }).provider).toBe('FILE');
  });
});
