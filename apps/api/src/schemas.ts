import { z } from 'zod';

const hex64 = z.string().regex(/^[0-9a-f]{64}$/i, 'Must be a 64-character hex SHA-256 string');
const slugRegex = /^[a-z0-9-]+$/;

export const blockTypeSchema = z.enum([
  'INCOME',
  'ALLOCATION',
  'EXPENSE',
  'YIELD',
  'CORRECTION',
  'MDR_SUBSIDY',
  'BATCH_SETTLEMENT',
]);

export const fundAccountSchema = z.enum([
  'WAKAF_ABADI',
  'WAKAF_TEMPORER',
  'HASIL_PENGELOLAAN',
  'OPERASIONAL_NAZHIR',
  'INFAK_TALANGAN',
]);

export const ikrarSchema = z.object({
  wakifName: z.string().min(1),
  wakifIdHash: z.string().min(1).optional(),
  aiwNumber: z.string().min(1).optional(),
  akadType: z.enum([
    'WAKAF_UANG_ABADI',
    'WAKAF_UANG_TEMPORER',
    'WAKAF_MELALUI_UANG',
    'WAKAF_ASET',
  ]),
  lksPwuCode: z.string().min(1).optional(),
  declaredAt: z.string().min(1),
  durationMonths: z.number().int().positive().optional(),
});

export const mdrIntegritySchema = z.object({
  grossAmount: z.number().positive(),
  gatewayFee: z.number().nonnegative(),
  subsidyAmount: z.number().nonnegative(),
  subsidySourceAccount: z.enum(['INFAK_TALANGAN', 'OPERASIONAL_NAZHIR']),
  netPrincipalAmount: z.number().positive(),
});

export const batchSettlementSchema = z.object({
  batchId: z.string().min(1),
  settlementDate: z.string().min(1),
  bankReference: z.string().min(1),
  itemCount: z.number().int().positive(),
  subLedgerMerkleRoot: hex64,
  totalAmount: z.number().positive(),
});

export const createBlockSchema = z.object({
  type: blockTypeSchema,
  programId: z.string().min(1),
  amount: z.number().finite(),
  currency: z.string().min(3).max(8).default('IDR'),
  fundAccount: fundAccountSchema.optional(),
  source: z.string().max(240).optional(),
  description: z.string().max(1000).optional(),
  evidenceHash: hex64.optional(),
  ikrar: ikrarSchema.optional(),
  mdrIntegrity: mdrIntegritySchema.optional(),
  batchSettlement: batchSettlementSchema.optional(),
  correctionOfHash: hex64.optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const allocationRatioSchema = z
  .object({
    program: z.number().min(0).max(100),
    reinvestasi: z.number().min(0).max(100),
    operasional: z.number().min(0).max(10, 'Hak operasional nazhir maks 10% (UU 41/2004)'),
  })
  .refine(
    (val) => Math.abs(val.program + val.reinvestasi + val.operasional - 100) < 0.01,
    { message: 'Total allocationRatio (program + reinvestasi + operasional) harus 100%' }
  );

export const createProgramSchema = z.object({
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(100).regex(slugRegex, 'Slug harus huruf kecil, angka, dan tanda hubung'),
  type: z
    .enum(['WAKAF_PRODUKTIF', 'PENDIDIKAN', 'MASJID', 'CSR', 'UMUM'])
    .default('WAKAF_PRODUKTIF'),
  allocationRatio: allocationRatioSchema.default({
    program: 50,
    reinvestasi: 40,
    operasional: 10,
  }),
  targetAmount: z.number().positive().nullable().optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'DRAFT']).default('ACTIVE'),
  description: z.string().max(1000).nullable().optional(),
});

export const updateProgramSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  type: z.enum(['WAKAF_PRODUKTIF', 'PENDIDIKAN', 'MASJID', 'CSR', 'UMUM']).optional(),
  allocationRatio: allocationRatioSchema.optional(),
  targetAmount: z.number().positive().nullable().optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'DRAFT']).optional(),
  description: z.string().max(1000).nullable().optional(),
});

export const createAssetSchema = z.object({
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(100).regex(slugRegex),
  category: z.enum(['FISIK', 'LIKUID', 'INVESTASI_SYARIAH']).default('LIKUID'),
  bookValue: z.number().nonnegative(),
  location: z.string().max(200).nullable().optional(),
  evidenceUrl: z.string().url().nullable().optional(),
  status: z.enum(['ACTIVE', 'DISPOSED', 'PENDING']).default('ACTIVE'),
  programId: z.string().min(1).nullable().optional(),
});

export const updateAssetSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  category: z.enum(['FISIK', 'LIKUID', 'INVESTASI_SYARIAH']).optional(),
  bookValue: z.number().nonnegative().optional(),
  location: z.string().max(200).nullable().optional(),
  evidenceUrl: z.string().url().nullable().optional(),
  status: z.enum(['ACTIVE', 'DISPOSED', 'PENDING']).optional(),
  programId: z.string().min(1).nullable().optional(),
});

export const updateConfigSchema = z.object({
  orgName: z.string().min(2).max(160),
  orgSlug: z.string().min(2).max(100).regex(slugRegex),
  registrationNumber: z.string().max(80).nullable().optional(),
  logoUrl: z.string().url().nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  footerText: z.string().max(500).nullable().optional(),
  currency: z.string().min(3).max(8).optional(),
  timezone: z.string().min(1).max(80).optional(),
  locale: z.string().min(2).max(10).optional(),
  gitRepo: z.string().max(240).nullable().optional(),
  publicKey: z.string().max(2000).nullable().optional(),
  blockchainAnchor: z.boolean().optional(),
});

export const verifyProofSchema = z.object({
  blockHash: hex64,
  blockIndex: z.number().int().nonnegative(),
  leaf: hex64,
  root: hex64,
  steps: z.array(
    z.object({
      position: z.enum(['left', 'right']),
      hash: hex64,
    })
  ),
});

export const createAnchorSchema = z.object({
  provider: z.enum(['FILE', 'GITHUB', 'POLYGON']).optional(),
});

export const governancePolicySnapshotSchema = z.object({
  policy_epoch: z.number().int(),
  updated_at_utc: z.string().min(1),
  frozen_stages: z.array(z.string()),
  max_nazhir_share_ratio: z.number().finite(),
  require_full_mdr_subsidy: z.boolean(),
  block_odoo_mutations: z.boolean(),
  policy_hash: z.string().min(1),
});

export const governanceAuditEntrySchema = z.object({
  index: z.number().int(),
  timestamp_utc: z.string().min(1),
  stage: z.string().min(1),
  node: z.string().min(1),
  schemes: z.array(z.string()),
  status: z.string().min(1),
  payload_hash: z.string().min(1),
  prev_hash: z.string().min(1),
  record_hash: z.string().min(1),
  policy_epoch: z.number().int().nullable().optional(),
  grant_id: z.string().nullable().optional(),
  decision: z.string().nullable().optional(),
});

export const governanceAnchorBundleSchema = z.object({
  contract: z.string().min(1),
  bundle_id: z.string(),
  node_id: z.string(),
  exported_at_utc: z.string().min(1),
  genesis_hash: z.string(),
  entry_count: z.number().int(),
  head_record_hash: z.string(),
  sub_ledger_merkle_root: z.string(),
  policy_snapshot: governancePolicySnapshotSchema,
  entries: z.array(governanceAuditEntrySchema),
  bundle_digest: z.string(),
});

export const anchorGovernanceBundleRequestSchema = z.object({
  programId: z.string().min(1),
  description: z.string().max(1000).optional(),
  bundle: governanceAnchorBundleSchema,
});
