import { describe, it, expect } from 'vitest';
import {
  generateSigningKeyPair,
  signBlockHash,
  verifyBlockSignature,
} from './signature.js';
import { sha256 } from './crypto.js';

describe('ed25519 signature engine', () => {
  it('signs and verifies block hashes cleanly', () => {
    const { publicKeyPem, privateKeyPem } = generateSigningKeyPair();
    const blockHash = sha256('block-0-payload');

    const signature = signBlockHash(blockHash, privateKeyPem);
    expect(signature.length).toBeGreaterThan(20);
    expect(verifyBlockSignature(blockHash, signature, publicKeyPem)).toBe(true);
  });

  it('rejects tampered hashes, tampered signatures, and wrong keys', () => {
    const keysA = generateSigningKeyPair();
    const keysB = generateSigningKeyPair();
    const hash = sha256('authentic-hash');
    const sig = signBlockHash(hash, keysA.privateKeyPem);

    expect(verifyBlockSignature(sha256('tampered-hash'), sig, keysA.publicKeyPem)).toBe(false);
    expect(verifyBlockSignature(hash, 'invalid-base64-sig', keysA.publicKeyPem)).toBe(false);
    expect(verifyBlockSignature(hash, sig, keysB.publicKeyPem)).toBe(false);
    expect(verifyBlockSignature(hash, '', keysA.publicKeyPem)).toBe(false);
  });
});
