import { z } from 'zod';

const optionalTrimmedString = z
  .string()
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    const trimmed = v.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  });

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    if (!val) return false;
    return ['1', 'true', 'yes', 'on'].includes(val.trim().toLowerCase());
  });

const normalizePem = (pem?: string): string | undefined => {
  if (!pem) return undefined;
  const trimmed = pem.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\\n/g, '\n');
};

export const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://waqf:waqf_secret@localhost:5432/waqf_chain'),

  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  API_KEY: optionalTrimmedString,
  CORS_ORIGIN: z.string().min(1).default('*'),

  DASHBOARD_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:3001'),
  API_INTERNAL_URL: z.string().url().default('http://localhost:3001'),

  STORAGE_TYPE: z.enum(['minio', 's3', 'local']).default('minio'),
  STORAGE_ENDPOINT: z.string().min(1).default('localhost:9000'),
  STORAGE_ACCESS_KEY: z.string().min(1).default('waqf'),
  STORAGE_SECRET_KEY: z.string().min(1).default('waqf_secret'),
  STORAGE_BUCKET: z.string().min(1).default('waqf-evidence'),
  STORAGE_USE_SSL: booleanFromEnv,

  NAZHIR_ORG_NAME: z.string().min(1).default('Asosiasi Nazhir Indonesia'),
  NAZHIR_ORG_SLUG: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, 'NAZHIR_ORG_SLUG must be lowercase alphanumeric with hyphens')
    .default('ani'),
  NAZHIR_BWI_REG: optionalTrimmedString,
  NAZHIR_CURRENCY: z.string().min(3).max(8).default('IDR'),
  NAZHIR_TIMEZONE: z.string().min(1).default('Asia/Jakarta'),

  LEDGER_SIGNING_PRIVATE_KEY: optionalTrimmedString,
  LEDGER_SIGNING_PUBLIC_KEY: optionalTrimmedString,

  ANCHOR_MODE: z.enum(['file', 'github', 'polygon']).default('file'),
  ANCHOR_FILE_PATH: z.string().min(1).default('./anchors/anchors.jsonl'),
  ANCHOR_GITHUB_TOKEN: optionalTrimmedString,
  ANCHOR_REPO_OWNER: z.string().min(1).default('asosiasinazhir'),
  ANCHOR_REPO_NAME: z.string().min(1).default('waqf-ledger-anchors'),
  POLYGON_RPC: z.string().url().default('https://polygon-rpc.com'),
  POLYGON_ANCHOR_PRIVATE_KEY: optionalTrimmedString,
});

export interface WaqfConfig {
  databaseUrl: string;
  apiPort: number;
  apiHost: string;
  apiKey?: string;
  corsOrigin: string;
  dashboardPort: number;
  publicApiUrl: string;
  internalApiUrl: string;
  storage: {
    type: 'minio' | 's3' | 'local';
    endpoint: string;
    accessKey: string;
    secretKey: string;
    bucket: string;
    useSsl: boolean;
  };
  nazhir: {
    orgName: string;
    orgSlug: string;
    bwiReg?: string;
    currency: string;
    timezone: string;
  };
  signingPrivateKey?: string;
  signingPublicKey?: string;
  anchor: {
    mode: 'file' | 'github' | 'polygon';
    filePath: string;
    githubToken?: string;
    repoOwner: string;
    repoName: string;
    polygonRpc: string;
    polygonPrivateKey?: string;
  };
}

/** Load and validate WAQF CHAIN runtime configuration from environment variables. */
export function loadConfig(env: Record<string, string | undefined> = process.env): WaqfConfig {
  const parsed = envSchema.parse(env);

  return {
    databaseUrl: parsed.DATABASE_URL,
    apiPort: parsed.API_PORT,
    apiHost: parsed.API_HOST,
    apiKey: parsed.API_KEY,
    corsOrigin: parsed.CORS_ORIGIN,
    dashboardPort: parsed.DASHBOARD_PORT,
    publicApiUrl: parsed.NEXT_PUBLIC_API_URL,
    internalApiUrl: parsed.API_INTERNAL_URL,
    storage: {
      type: parsed.STORAGE_TYPE,
      endpoint: parsed.STORAGE_ENDPOINT,
      accessKey: parsed.STORAGE_ACCESS_KEY,
      secretKey: parsed.STORAGE_SECRET_KEY,
      bucket: parsed.STORAGE_BUCKET,
      useSsl: parsed.STORAGE_USE_SSL,
    },
    nazhir: {
      orgName: parsed.NAZHIR_ORG_NAME,
      orgSlug: parsed.NAZHIR_ORG_SLUG,
      bwiReg: parsed.NAZHIR_BWI_REG,
      currency: parsed.NAZHIR_CURRENCY,
      timezone: parsed.NAZHIR_TIMEZONE,
    },
    signingPrivateKey: normalizePem(parsed.LEDGER_SIGNING_PRIVATE_KEY),
    signingPublicKey: normalizePem(parsed.LEDGER_SIGNING_PUBLIC_KEY),
    anchor: {
      mode: parsed.ANCHOR_MODE,
      filePath: parsed.ANCHOR_FILE_PATH,
      githubToken: parsed.ANCHOR_GITHUB_TOKEN,
      repoOwner: parsed.ANCHOR_REPO_OWNER,
      repoName: parsed.ANCHOR_REPO_NAME,
      polygonRpc: parsed.POLYGON_RPC,
      polygonPrivateKey: parsed.POLYGON_ANCHOR_PRIVATE_KEY,
    },
  };
}

function maskDatabaseUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (!u.password) {
      return u.toString();
    }
    const authUser = u.username ? `${encodeURIComponent(u.username)}:` : '';
    const hostPart = u.host;
    return `${u.protocol}//${authUser}[REDACTED]@${hostPart}${u.pathname}${u.search}${u.hash}`;
  } catch {
    return '[REDACTED]';
  }
}

function maskSecret(secret?: string): string | undefined {
  return secret ? '[REDACTED]' : undefined;
}

/** Return a copy of WaqfConfig with credentials and private keys masked for safe logging. */
export function redactConfig(config: WaqfConfig): Record<string, unknown> {
  return {
    ...config,
    databaseUrl: maskDatabaseUrl(config.databaseUrl),
    apiKey: maskSecret(config.apiKey),
    signingPrivateKey: maskSecret(config.signingPrivateKey),
    storage: {
      ...config.storage,
      secretKey: '[REDACTED]',
    },
    anchor: {
      ...config.anchor,
      githubToken: maskSecret(config.anchor.githubToken),
      polygonPrivateKey: maskSecret(config.anchor.polygonPrivateKey),
    },
  };
}
