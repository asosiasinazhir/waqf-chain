import { describe, it, expect } from 'vitest';
import { loadConfig, redactConfig } from './index.js';

describe('@waqf/config', () => {
  it('loads sensible defaults from empty env', () => {
    const cfg = loadConfig({});
    expect(cfg.apiPort).toBe(3001);
    expect(cfg.apiHost).toBe('0.0.0.0');
    expect(cfg.apiKey).toBeUndefined();
    expect(cfg.dashboardPort).toBe(3000);
    expect(cfg.nazhir.orgSlug).toBe('ani');
    expect(cfg.nazhir.currency).toBe('IDR');
    expect(cfg.anchor.mode).toBe('file');
    expect(cfg.storage.useSsl).toBe(false);
  });

  it('parses custom overrides and normalizes escaped PEM newlines', () => {
    const cfg = loadConfig({
      DATABASE_URL: 'postgresql://user:supersecret@db.local:5432/waqf',
      API_PORT: '4000',
      API_KEY: '  secret-api-key  ',
      STORAGE_USE_SSL: 'true',
      NAZHIR_ORG_NAME: 'Nazhir Amanah',
      NAZHIR_ORG_SLUG: 'nazhir-amanah',
      NAZHIR_BWI_REG: '3.3.00123',
      ANCHOR_MODE: 'github',
      ANCHOR_GITHUB_TOKEN: 'ghp_test123',
      LEDGER_SIGNING_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----',
    });

    expect(cfg.apiPort).toBe(4000);
    expect(cfg.apiKey).toBe('secret-api-key');
    expect(cfg.storage.useSsl).toBe(true);
    expect(cfg.nazhir.bwiReg).toBe('3.3.00123');
    expect(cfg.anchor.mode).toBe('github');
    expect(cfg.signingPrivateKey).toContain('\nABC\n');
  });

  it('rejects invalid port or slug', () => {
    expect(() => loadConfig({ API_PORT: '99999' })).toThrow();
    expect(() => loadConfig({ NAZHIR_ORG_SLUG: 'Invalid Slug!' })).toThrow();
    expect(() => loadConfig({ ANCHOR_MODE: 'solana' })).toThrow();
  });

  it('redacts sensitive fields while keeping safe metadata', () => {
    const cfg = loadConfig({
      DATABASE_URL: 'postgresql://waqf:topsecret@localhost:5432/waqf_chain',
      API_KEY: 'key-123',
      LEDGER_SIGNING_PRIVATE_KEY: 'priv-key',
      ANCHOR_GITHUB_TOKEN: 'gh-tok',
      POLYGON_ANCHOR_PRIVATE_KEY: '0xdeadbeef',
    });

    const redacted = redactConfig(cfg) as Record<string, any>;
    expect(redacted.databaseUrl).not.toContain('topsecret');
    expect(redacted.databaseUrl).toContain('[REDACTED]');
    expect(redacted.apiKey).toBe('[REDACTED]');
    expect(redacted.signingPrivateKey).toBe('[REDACTED]');
    expect(redacted.storage.secretKey).toBe('[REDACTED]');
    expect(redacted.anchor.githubToken).toBe('[REDACTED]');
    expect(redacted.anchor.polygonPrivateKey).toBe('[REDACTED]');
    expect(redacted.nazhir.orgSlug).toBe('ani');
  });
});
