import type { BlockData, MerkleProof } from './types';

function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => normalizeValue(item));
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(rec).sort()) {
      const prop = rec[key];
      if (prop !== undefined) {
        sorted[key] = normalizeValue(prop);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalizeBrowser(value: unknown): string {
  return JSON.stringify(normalizeValue(value));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.toLowerCase();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const res = new Uint8Array(a.length + b.length);
  res.set(a, 0);
  res.set(b, a.length);
  return res;
}

export async function sha256Bytes(input: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBytes = await sha256Bytes(encoded);
  return bytesToHex(hashBytes);
}

export async function computeBlockHashBrowser(
  index: number,
  prevHash: string,
  data: BlockData,
  timestamp: string
): Promise<string> {
  const iso = new Date(timestamp).toISOString();
  const payload = canonicalizeBrowser({
    index,
    prevHash,
    data,
    timestamp: iso,
  });
  return sha256Hex(payload);
}

export async function verifyMerkleProofBrowser(proof: MerkleProof): Promise<{
  valid: boolean;
  recomputedLeaf: string;
  recomputedRoot: string;
}> {
  const recomputedLeaf = await sha256Hex(proof.blockHash);
  if (recomputedLeaf !== proof.leaf.toLowerCase()) {
    return {
      valid: false,
      recomputedLeaf,
      recomputedRoot: '',
    };
  }

  let acc = hexToBytes(recomputedLeaf);
  for (const step of proof.steps) {
    const sibling = hexToBytes(step.hash);
    const pair = compareBytes(acc, sibling) <= 0 ? concatBytes(acc, sibling) : concatBytes(sibling, acc);
    acc = await sha256Bytes(pair);
  }

  const recomputedRoot = bytesToHex(acc);
  return {
    valid: recomputedRoot === proof.root.toLowerCase(),
    recomputedLeaf,
    recomputedRoot,
  };
}
