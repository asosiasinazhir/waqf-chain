import type { AnchorPayload, AnchorProvider, AnchorResult } from '../types.js';

export interface PolygonAnchorOptions {
  rpcUrl: string;
  privateKey?: string;
  fetchFn?: typeof fetch;
}

const WAQF_CALLDATA_PREFIX = '0x57415146'; // ASCII "WAQF"

export class PolygonAnchorProvider implements AnchorProvider {
  readonly provider = 'POLYGON' as const;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: PolygonAnchorOptions) {
    this.fetchFn = options.fetchFn || fetch;
  }

  encodeAnchorCalldata(merkleRoot: string): string {
    const clean = merkleRoot.replace(/^0x/i, '').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(clean)) {
      throw new Error('Invalid Merkle root: expected 64-character hex SHA-256.');
    }
    return `${WAQF_CALLDATA_PREFIX}${clean}`;
  }

  async verifyTransactionReceipt(
    txHash: string,
    expectedMerkleRoot?: string
  ): Promise<{
    confirmed: boolean;
    blockNumber?: string;
    calldataMatched?: boolean;
  }> {
    if (!this.options.rpcUrl?.trim()) {
      throw new Error('Polygon verification requires POLYGON_RPC to be configured.');
    }

    const receiptRes = await this.fetchFn(this.options.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getTransactionReceipt',
        params: [txHash],
      }),
    });

    if (!receiptRes.ok) {
      throw new Error(`Polygon RPC HTTP ${receiptRes.status}`);
    }

    const receiptJson = (await receiptRes.json()) as {
      result?: { status?: string; blockNumber?: string } | null;
      error?: { message: string };
    };

    if (receiptJson.error) {
      throw new Error(`Polygon RPC error: ${receiptJson.error.message}`);
    }

    const receipt = receiptJson.result;
    if (!receipt || receipt.status !== '0x1') {
      return { confirmed: false };
    }

    let calldataMatched: boolean | undefined;
    if (expectedMerkleRoot) {
      const txRes = await this.fetchFn(this.options.rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'eth_getTransactionByHash',
          params: [txHash],
        }),
      });
      if (txRes.ok) {
        const txJson = (await txRes.json()) as {
          result?: { input?: string } | null;
        };
        const expected = this.encodeAnchorCalldata(expectedMerkleRoot).toLowerCase();
        calldataMatched = (txJson.result?.input || '').toLowerCase() === expected;
      }
    }

    return {
      confirmed: true,
      blockNumber: receipt.blockNumber,
      calldataMatched,
    };
  }

  async anchor(payload: AnchorPayload): Promise<AnchorResult> {
    if (!this.options.rpcUrl?.trim() || !this.options.privateKey?.trim()) {
      throw new Error(
        'Polygon anchoring requires POLYGON_RPC and POLYGON_ANCHOR_PRIVATE_KEY to be configured.'
      );
    }

    const calldata = this.encodeAnchorCalldata(payload.merkleRoot);
    throw new Error(
      `Polygon RPC raw transaction signing requires an external wallet/relayer. Submit calldata ${calldata} or switch ANCHOR_MODE to 'file' or 'github'.`
    );
  }
}
