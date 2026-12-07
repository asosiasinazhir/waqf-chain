import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from 'node:crypto';

function normalizePem(pem: string): string {
  return pem.trim().replace(/\\n/g, '\n');
}

export function generateSigningKeyPair(): {
  publicKeyPem: string;
  privateKeyPem: string;
} {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  return {
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
  };
}

export function signBlockHash(hash: string, privateKeyPem: string): string {
  const key = createPrivateKey(normalizePem(privateKeyPem));
  const sig = sign(null, Buffer.from(hash, 'utf8'), key);
  return sig.toString('base64');
}

export function verifyBlockSignature(
  hash: string,
  signature: string,
  publicKeyPem: string
): boolean {
  if (!signature || !publicKeyPem) {
    return false;
  }

  try {
    const key = createPublicKey(normalizePem(publicKeyPem));
    const sigBuf = Buffer.from(signature, 'base64');
    return verify(null, Buffer.from(hash, 'utf8'), key, sigBuf);
  } catch {
    return false;
  }
}
