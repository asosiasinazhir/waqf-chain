import { getMerkleRoot, type LedgerBlock } from '@waqf/core';
import { FileAnchorProvider } from './providers/file.js';
import { GitHubAnchorProvider } from './providers/github.js';
import { PolygonAnchorProvider } from './providers/polygon.js';
import type {
  AnchorPayload,
  AnchorProvider,
  AnchorTargetProvider,
  AnchorVerification,
} from './types.js';

export * from './types.js';
export * from './providers/file.js';
export * from './providers/github.js';
export * from './providers/polygon.js';

export interface AnchorFactoryConfig {
  mode: 'file' | 'github' | 'polygon' | AnchorTargetProvider;
  filePath?: string;
  githubToken?: string;
  repoOwner?: string;
  repoName?: string;
  polygonRpc?: string;
  polygonPrivateKey?: string;
}

export function buildAnchorPayload(orgSlug: string, blocks: LedgerBlock[]): AnchorPayload {
  if (blocks.length === 0) {
    throw new Error('Cannot build anchor payload from an empty ledger.');
  }

  const ordered = [...blocks].sort((a, b) => a.index - b.index);
  const first = ordered[0];
  const last = ordered[ordered.length - 1];

  return {
    version: '1.0',
    orgSlug,
    merkleRoot: getMerkleRoot(ordered),
    fromBlockIndex: first.index,
    toBlockIndex: last.index,
    blockCount: ordered.length,
    latestBlockHash: last.hash,
    timestamp: new Date().toISOString(),
  };
}

export function verifyAnchorAgainstBlocks(
  blocks: LedgerBlock[],
  anchor: {
    merkleRoot: string;
    fromBlockIndex: number;
    toBlockIndex: number;
  }
): AnchorVerification {
  const slice = blocks
    .filter((b) => b.index >= anchor.fromBlockIndex && b.index <= anchor.toBlockIndex)
    .sort((a, b) => a.index - b.index);

  const expectedCount = anchor.toBlockIndex - anchor.fromBlockIndex + 1;
  if (slice.length !== expectedCount) {
    return {
      valid: false,
      reason: `Expected ${expectedCount} blocks in range #${anchor.fromBlockIndex}-#${anchor.toBlockIndex}, found ${slice.length}.`,
      expectedRoot: anchor.merkleRoot,
      actualRoot: slice.length > 0 ? getMerkleRoot(slice) : '',
    };
  }

  const actualRoot = getMerkleRoot(slice);
  if (actualRoot.toLowerCase() !== anchor.merkleRoot.toLowerCase()) {
    return {
      valid: false,
      reason: 'Computed Merkle root does not match anchored Merkle root.',
      expectedRoot: anchor.merkleRoot,
      actualRoot,
    };
  }

  return {
    valid: true,
    expectedRoot: anchor.merkleRoot,
    actualRoot,
  };
}

export function createAnchorProvider(config: AnchorFactoryConfig): AnchorProvider {
  const mode = config.mode.toUpperCase();
  switch (mode) {
    case 'FILE':
      return new FileAnchorProvider(config.filePath || './anchors/anchors.jsonl');
    case 'GITHUB':
      return new GitHubAnchorProvider({
        token: config.githubToken || '',
        owner: config.repoOwner || '',
        repo: config.repoName || '',
      });
    case 'POLYGON':
      return new PolygonAnchorProvider({
        rpcUrl: config.polygonRpc || 'https://polygon-rpc.com',
        privateKey: config.polygonPrivateKey,
      });
    default:
      throw new Error(`Unsupported anchor provider mode: ${config.mode}`);
  }
}
