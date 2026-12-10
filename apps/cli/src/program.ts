import { readFile, writeFile } from 'node:fs/promises';
import { Command } from 'commander';
import { cancel, intro, isCancel, outro, text } from '@clack/prompts';
import {
  GENESIS_PREV_HASH,
  computeBlockHash,
  computeFinancialSummary,
  generateSigningKeyPair,
  getMerkleRoot,
  signBlockHash,
  validateBlockCompliance,
  verifyBlockSignature,
  verifyChain,
  verifyGovernanceAnchorBundle,
  type AkadType,
  type BlockData,
  type BlockType,
  type FundAccountType,
  type LedgerBlock as CoreLedgerBlock,
  type WaqfGovernanceAnchorBundle,
} from '@waqf/core';
import { loadConfig } from '@waqf/config';
import {
  buildAnchorPayload,
  createAnchorProvider,
  verifyAnchorAgainstBlocks,
} from '@waqf/anchor';
import {
  formatLpjCsv,
  formatLpjJson,
  formatLpjMarkdown,
  generateLpjReport,
} from '@waqf/lpj';
import { Prisma, PrismaClient } from '@waqf/prisma';

export interface RecordCommandOptions {
  program: string;
  amount: string;
  type: BlockType;
  currency?: string;
  fundAccount?: FundAccountType;
  source?: string;
  desc?: string;
  wakif?: string;
  aiw?: string;
  akad?: AkadType;
  duration?: string;
  gross?: string;
  mdrFee?: string;
  subsidy?: string;
  evidenceHash?: string;
  correctionOf?: string;
}

export function buildBlockDataFromOptions(
  programId: string,
  options: RecordCommandOptions
): BlockData {
  const amount = Number.parseFloat(options.amount);
  if (!Number.isFinite(amount)) {
    throw new Error(`Nominal --amount tidak valid: ${options.amount}`);
  }

  const data: BlockData = {
    type: options.type,
    programId,
    amount,
    currency: options.currency || 'IDR',
    ...(options.fundAccount ? { fundAccount: options.fundAccount } : {}),
    ...(options.source ? { source: options.source } : {}),
    ...(options.desc ? { description: options.desc } : {}),
    ...(options.evidenceHash ? { evidenceHash: options.evidenceHash } : {}),
    ...(options.correctionOf ? { correctionOfHash: options.correctionOf } : {}),
  };

  if (options.wakif || options.aiw || options.akad) {
    data.ikrar = {
      wakifName: options.wakif || options.source || 'Hamba Allah',
      ...(options.aiw ? { aiwNumber: options.aiw } : {}),
      akadType: options.akad || 'WAKAF_UANG_ABADI',
      declaredAt: new Date().toISOString(),
      ...(options.duration
        ? { durationMonths: Number.parseInt(options.duration, 10) }
        : {}),
    };
  }

  if (options.gross || options.mdrFee || options.subsidy) {
    const grossAmount = options.gross ? Number.parseFloat(options.gross) : amount;
    const gatewayFee = options.mdrFee ? Number.parseFloat(options.mdrFee) : 0;
    const subsidyAmount = options.subsidy
      ? Number.parseFloat(options.subsidy)
      : gatewayFee;
    data.mdrIntegrity = {
      grossAmount,
      gatewayFee,
      subsidyAmount,
      subsidySourceAccount: 'INFAK_TALANGAN',
      netPrincipalAmount: grossAmount,
    };
  }

  return data;
}

function unwrapPrompt<T>(value: T | symbol): T {
  if (isCancel(value)) {
    cancel('Operasi dibatalkan oleh pengguna.');
    throw new Error('Cancelled');
  }
  return value;
}

async function resolveProgram(prisma: PrismaClient, idOrSlug: string) {
  return prisma.program.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
    },
  });
}

function toCoreBlocks(
  rows: Array<{
    id: string;
    index: number;
    prevHash: string;
    data: unknown;
    hash: string;
    timestamp: Date;
    signature: string | null;
    merkleRoot: string | null;
  }>
): CoreLedgerBlock[] {
  return rows.map((r) => ({
    id: r.id,
    index: r.index,
    prevHash: r.prevHash,
    data: r.data as BlockData,
    hash: r.hash,
    timestamp: r.timestamp,
    signature: r.signature,
    merkleRoot: r.merkleRoot,
  }));
}

export async function verifyGovernanceFile(filePath: string) {
  const rawText = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(rawText) as WaqfGovernanceAnchorBundle;
  return verifyGovernanceAnchorBundle(parsed);
}

export function createCliProgram(createPrisma = () => new PrismaClient()): Command {
  const cli = new Command();

  cli
    .name('waqf')
    .description('WAQF CHAIN CLI — Immutable ledger & PSAK 112 compliance tool for nazhir')
    .version('0.1.0');

  // INIT COMMAND
  cli
    .command('init')
    .description('Initialize or update nazhir organization configuration')
    .option('--org <name>', 'Organization name')
    .option('--slug <slug>', 'Organization slug')
    .option('--bwi-reg <number>', 'BWI registration number')
    .option('--generate-keys', 'Generate Ed25519 signing keypair')
    .action(async (options) => {
      const prisma = createPrisma();
      try {
        intro('⚡ WAQF CHAIN Init');

        const orgName =
          options.org ||
          unwrapPrompt(
            await text({
              message: 'Nama lembaga nazhir?',
              placeholder: 'Yayasan Amal Produktif',
            })
          );

        const orgSlug =
          options.slug ||
          unwrapPrompt(
            await text({
              message: 'Slug lembaga (huruf kecil, tanpa spasi)?',
              placeholder: 'amal-produktif',
            })
          );

        const keypair = options.generateKeys ? generateSigningKeyPair() : null;

        await prisma.nazhirConfig.upsert({
          where: { orgSlug: String(orgSlug) },
          update: {
            orgName: String(orgName),
            ...(options.bwiReg ? { registrationNumber: String(options.bwiReg) } : {}),
            ...(keypair ? { publicKey: keypair.publicKeyPem } : {}),
          },
          create: {
            orgName: String(orgName),
            orgSlug: String(orgSlug),
            registrationNumber: options.bwiReg ? String(options.bwiReg) : null,
            currency: 'IDR',
            timezone: 'Asia/Jakarta',
            ...(keypair ? { publicKey: keypair.publicKeyPem } : {}),
          },
        });

        if (keypair) {
          console.log('\n🔐 Generated Ed25519 signing keypair.');
          console.log('   Simpan PRIVATE KEY berikut di .env sebagai LEDGER_SIGNING_PRIVATE_KEY (jangan commit ke Git!):');
          console.log(keypair.privateKeyPem);
        }

        outro('✅ Nazhir configured. Run `waqf program list` or `waqf record` to continue.');
      } finally {
        await prisma.$disconnect();
      }
    });

  // PROGRAM COMMANDS
  const programCmd = cli.command('program').description('Manage waqf programs');

  programCmd
    .command('create')
    .description('Create a new waqf program')
    .requiredOption('--name <name>', 'Program name')
    .requiredOption('--slug <slug>', 'Program slug')
    .option('--type <type>', 'WAKAF_PRODUKTIF|PENDIDIKAN|MASJID|CSR|UMUM', 'WAKAF_PRODUKTIF')
    .option('--target <amount>', 'Target fund amount')
    .option('--desc <description>', 'Program description')
    .action(async (options) => {
      const prisma = createPrisma();
      try {
        const created = await prisma.program.create({
          data: {
            name: options.name,
            slug: options.slug,
            type: options.type,
            targetAmount: options.target ? new Prisma.Decimal(options.target) : null,
            description: options.desc ?? null,
          },
        });
        console.log(`✅ Program created: ${created.name} (id: ${created.id}, slug: ${created.slug})`);
      } finally {
        await prisma.$disconnect();
      }
    });

  programCmd
    .command('list')
    .description('List waqf programs')
    .action(async () => {
      const prisma = createPrisma();
      try {
        const rows = await prisma.program.findMany({ orderBy: { createdAt: 'asc' } });
        if (rows.length === 0) {
          console.log('⚠️  Belum ada program.');
          return;
        }
        for (const p of rows) {
          console.log(`- [${p.status}] ${p.name} (slug: ${p.slug}, id: ${p.id}, type: ${p.type})`);
        }
      } finally {
        await prisma.$disconnect();
      }
    });

  // ASSET COMMANDS
  const assetCmd = cli.command('asset').description('Manage waqf assets');

  assetCmd
    .command('add')
    .description('Register a waqf asset')
    .requiredOption('--name <name>', 'Asset name')
    .requiredOption('--slug <slug>', 'Asset slug')
    .requiredOption('--value <number>', 'Book value')
    .option('--category <cat>', 'FISIK|LIKUID|INVESTASI_SYARIAH', 'LIKUID')
    .option('--location <loc>', 'Location or custodian')
    .option('--program <idOrSlug>', 'Linked program ID or slug')
    .action(async (options) => {
      const prisma = createPrisma();
      try {
        let programId: string | null = null;
        if (options.program) {
          const prog = await resolveProgram(prisma, options.program);
          if (!prog) {
            throw new Error(`Program '${options.program}' tidak ditemukan.`);
          }
          programId = prog.id;
        }
        const created = await prisma.asset.create({
          data: {
            name: options.name,
            slug: options.slug,
            category: options.category,
            bookValue: new Prisma.Decimal(options.value),
            location: options.location ?? null,
            programId,
          },
        });
        console.log(`✅ Asset registered: ${created.name} (slug: ${created.slug}, Rp ${created.bookValue.toString()})`);
      } finally {
        await prisma.$disconnect();
      }
    });

  assetCmd
    .command('list')
    .description('List registered waqf assets')
    .action(async () => {
      const prisma = createPrisma();
      try {
        const rows = await prisma.asset.findMany({ orderBy: { createdAt: 'asc' } });
        if (rows.length === 0) {
          console.log('⚠️  Belum ada aset tercatat.');
          return;
        }
        for (const a of rows) {
          console.log(`- [${a.category}/${a.status}] ${a.name} — Rp ${Number(a.bookValue).toLocaleString('id-ID')}`);
        }
      } finally {
        await prisma.$disconnect();
      }
    });

  // RECORD COMMAND
  cli
    .command('record')
    .description('Record a new compliance-checked ledger block atomically')
    .requiredOption('--program <idOrSlug>', 'Program ID or slug')
    .requiredOption('--amount <number>', 'Amount')
    .option('--type <type>', 'INCOME|ALLOCATION|EXPENSE|YIELD|CORRECTION|MDR_SUBSIDY|BATCH_SETTLEMENT', 'INCOME')
    .option('--currency <currency>', 'Currency code', 'IDR')
    .option('--fund-account <account>', 'WAKAF_ABADI|WAKAF_TEMPORER|HASIL_PENGELOLAAN|OPERASIONAL_NAZHIR|INFAK_TALANGAN')
    .option('--source <source>', 'Source or counterparty')
    .option('--desc <description>', 'Transaction description')
    .option('--wakif <name>', 'Wakif name for ikrar metadata')
    .option('--aiw <number>', 'AIW/SWU certificate number')
    .option('--akad <type>', 'WAKAF_UANG_ABADI|WAKAF_UANG_TEMPORER|WAKAF_MELALUI_UANG|WAKAF_ASET')
    .option('--duration <months>', 'Duration in months for temporary waqf')
    .option('--gross <amount>', 'Gross wakif amount before gateway fee')
    .option('--mdr-fee <amount>', 'Payment gateway fee covered by subsidy')
    .option('--subsidy <amount>', 'Subsidy amount from infak/operasional')
    .option('--evidence-hash <sha256>', 'SHA-256 hash of supporting document')
    .option('--correction-of <hash>', 'Target block hash when --type CORRECTION')
    .action(async (options: RecordCommandOptions) => {
      const prisma = createPrisma();
      const cfg = loadConfig();
      try {
        const prog = await resolveProgram(prisma, options.program);
        if (!prog) {
          throw new Error(`Program '${options.program}' tidak ditemukan.`);
        }

        const data = buildBlockDataFromOptions(prog.id, options);
        const compliance = validateBlockCompliance(data);
        if (!compliance.compliant) {
          console.error('❌ Transaksi ditolak karena melanggar aturan kepatuhan ANI / PSAK 112:');
          for (const err of compliance.errors) {
            console.error(`   [${err.code}] ${err.message}`);
          }
          process.exitCode = 1;
          return;
        }
        for (const warn of compliance.warnings) {
          console.warn(`⚠️  [${warn.code}] ${warn.message}`);
        }

        const block = await prisma.$transaction(
          async (tx) => {
            const existing = await tx.ledgerBlock.findMany({ orderBy: { index: 'asc' } });
            const last = existing.length > 0 ? existing[existing.length - 1] : null;
            const index = last ? last.index + 1 : 0;
            const prevHash = last ? last.hash : GENESIS_PREV_HASH;
            const timestamp = new Date();
            const hash = computeBlockHash(index, prevHash, data, timestamp);
            const signature = cfg.signingPrivateKey
              ? signBlockHash(hash, cfg.signingPrivateKey)
              : null;

            const nextCore = [
              ...toCoreBlocks(existing),
              {
                id: 'pending',
                index,
                prevHash,
                data,
                hash,
                timestamp,
                signature,
              },
            ];
            const merkleRoot = getMerkleRoot(nextCore);

            return tx.ledgerBlock.create({
              data: {
                index,
                prevHash,
                data: data as unknown as Prisma.InputJsonValue,
                hash,
                timestamp,
                signature,
                merkleRoot,
                programId: data.programId,
                blockType: data.type,
                fundAccount: data.fundAccount ?? null,
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );

        console.log(`🔗 Block #${block.index} recorded (${block.blockType})`);
        console.log(`   Hash:       ${block.hash}`);
        console.log(`   PrevHash:   ${block.prevHash}`);
        console.log(`   MerkleRoot: ${block.merkleRoot}`);
      } finally {
        await prisma.$disconnect();
      }
    });

  // VERIFY COMMAND
  cli
    .command('verify')
    .description('Verify cryptographic integrity of the entire ledger chain, signatures, and anchor')
    .action(async () => {
      const prisma = createPrisma();
      const cfg = loadConfig();
      try {
        const [rows, dbConfig, latestAnchor] = await Promise.all([
          prisma.ledgerBlock.findMany({ orderBy: { index: 'asc' } }),
          prisma.nazhirConfig.findFirst({ orderBy: { createdAt: 'asc' } }),
          prisma.anchorRecord.findFirst({ orderBy: { anchoredAt: 'desc' } }),
        ]);

        if (rows.length === 0) {
          console.log('⚠️  Ledger kosong (0 blok).');
          return;
        }

        const blocks = toCoreBlocks(rows);
        console.log(`🔍 Verifying ${blocks.length} blocks (hashes, chain links, signatures)...`);
        const result = verifyChain(blocks);

        if (!result.valid) {
          console.error(`❌ Chain verification FAILED at index #${result.brokenAtIndex} (${result.reason})`);
          if (result.expectedHash) console.error(`   Expected: ${result.expectedHash}`);
          if (result.actualHash) console.error(`   Actual:   ${result.actualHash}`);
          process.exitCode = 1;
          return;
        }

        const publicKey = dbConfig?.publicKey || cfg.signingPublicKey || null;
        let signedCount = 0;
        let invalidSigCount = 0;
        for (const blk of blocks) {
          if (blk.signature) {
            signedCount += 1;
            if (publicKey && !verifyBlockSignature(blk.hash, blk.signature, publicKey)) {
              invalidSigCount += 1;
              console.error(`❌ Invalid Ed25519 signature at block #${blk.index}`);
            }
          }
        }

        if (invalidSigCount > 0) {
          process.exitCode = 1;
          return;
        }

        if (latestAnchor) {
          const anchorCheck = verifyAnchorAgainstBlocks(blocks, latestAnchor);
          if (!anchorCheck.valid) {
            console.error(`❌ Anchor mismatch: ${anchorCheck.reason}`);
            process.exitCode = 1;
            return;
          }
          console.log(`⚓ Anchor verified (${latestAnchor.provider}): ${latestAnchor.externalRef}`);
        }

        console.log(`✅ Chain valid. ${blocks.length} blocks verified (${signedCount} signed).`);
        console.log(`   Merkle Root: ${result.merkleRoot}`);
      } finally {
        await prisma.$disconnect();
      }
    });

  // VERIFY GOVERNANCE BUNDLE COMMAND
  cli
    .command('verify-governance')
    .description('Verify a waqf-governance-anchor-v1 NAEOS audit bundle JSON file')
    .argument('<file>', 'Path to waqf-governance-anchor-v1 JSON bundle file')
    .option('--json', 'Output JSON verification report')
    .action(async (file: string, options: { json?: boolean }) => {
      try {
        const res = await verifyGovernanceFile(file);
        if (options.json) {
          console.log(JSON.stringify(res, null, 2));
        } else if (res.valid) {
          console.log(
            `✅ Governance bundle valid (${res.bundleId}, epoch=${res.policyEpoch}, entries=${res.entryCount})`
          );
          console.log(`   Sub-Ledger Merkle: ${res.subLedgerMerkleRoot}`);
          console.log(`   Bundle Digest:     ${res.bundleDigest}`);
        } else {
          console.error(`❌ Governance bundle invalid (${res.bundleId}):`);
          for (const err of res.errors) {
            console.error(`   - [${err.code}] ${err.message}`);
          }
        }
        if (!res.valid) {
          process.exitCode = 1;
        }
      } catch (err) {
        console.error(
          `❌ Failed to verify governance bundle: ${err instanceof Error ? err.message : String(err)}`
        );
        process.exitCode = 1;
      }
    });

  // ANCHOR COMMAND
  cli
    .command('anchor')
    .description('Anchor current ledger Merkle root to external target')
    .option('--provider <mode>', 'file|github|polygon')
    .action(async (options) => {
      const prisma = createPrisma();
      const cfg = loadConfig();
      try {
        const [rows, dbConfig] = await Promise.all([
          prisma.ledgerBlock.findMany({ orderBy: { index: 'asc' } }),
          prisma.nazhirConfig.findFirst({ orderBy: { createdAt: 'asc' } }),
        ]);

        if (rows.length === 0) {
          console.error('❌ Cannot anchor an empty ledger.');
          process.exitCode = 1;
          return;
        }

        const blocks = toCoreBlocks(rows);
        const chainCheck = verifyChain(blocks);
        if (!chainCheck.valid) {
          console.error(`❌ Refusing to anchor corrupted ledger at #${chainCheck.brokenAtIndex}`);
          process.exitCode = 1;
          return;
        }

        const orgSlug = dbConfig?.orgSlug || cfg.nazhir.orgSlug;
        const payload = buildAnchorPayload(orgSlug, blocks);
        const provider = createAnchorProvider({
          ...cfg.anchor,
          mode: options.provider || cfg.anchor.mode,
        });
        const res = await provider.anchor(payload);

        const saved = await prisma.anchorRecord.create({
          data: {
            merkleRoot: payload.merkleRoot,
            fromBlockIndex: payload.fromBlockIndex,
            toBlockIndex: payload.toBlockIndex,
            blockCount: payload.blockCount,
            provider: res.provider,
            externalRef: res.externalRef,
            externalUrl: res.externalUrl ?? null,
            payload: res.payload as unknown as Prisma.InputJsonValue,
            anchoredAt: res.anchoredAt,
          },
        });

        console.log(`⚓ Anchored blocks #${saved.fromBlockIndex}-#${saved.toBlockIndex} via ${saved.provider}`);
        console.log(`   Merkle Root: ${saved.merkleRoot}`);
        console.log(`   Ref:         ${saved.externalRef}`);
      } finally {
        await prisma.$disconnect();
      }
    });

  // LPJ REPORT COMMAND
  cli
    .command('lpj')
    .description('Generate BWI / PSAK 112 accountability report')
    .option('--from <date>', 'Start date (YYYY-MM-DD)')
    .option('--to <date>', 'End date (YYYY-MM-DD)')
    .option('--format <fmt>', 'json|markdown|csv', 'markdown')
    .option('--out <path>', 'Write output to file path instead of stdout')
    .action(async (options) => {
      const prisma = createPrisma();
      const cfg = loadConfig();
      try {
        const [rows, programs, assets, latestAnchor, dbConfig] = await Promise.all([
          prisma.ledgerBlock.findMany({ orderBy: { index: 'asc' } }),
          prisma.program.findMany({ orderBy: { createdAt: 'asc' } }),
          prisma.asset.findMany({ orderBy: { createdAt: 'asc' } }),
          prisma.anchorRecord.findFirst({ orderBy: { anchoredAt: 'desc' } }),
          prisma.nazhirConfig.findFirst({ orderBy: { createdAt: 'asc' } }),
        ]);

        const blocks = toCoreBlocks(rows);
        const today = new Date().toISOString().slice(0, 10);
        const firstYear =
          blocks.length > 0
            ? new Date(blocks[0].timestamp).getUTCFullYear()
            : new Date().getUTCFullYear();
        const from = options.from || `${firstYear}-01-01`;
        const to = options.to || today;

        const report = generateLpjReport({
          orgName: dbConfig?.orgName || cfg.nazhir.orgName,
          orgSlug: dbConfig?.orgSlug || cfg.nazhir.orgSlug,
          registrationNumber: dbConfig?.registrationNumber ?? cfg.nazhir.bwiReg ?? null,
          currency: dbConfig?.currency || cfg.nazhir.currency,
          period: { from, to },
          blocks,
          programs: programs.map((p) => ({
            ...p,
            targetAmount: p.targetAmount ? p.targetAmount.toNumber() : null,
          })),
          assets: assets.map((a) => ({
            ...a,
            bookValue: a.bookValue.toNumber(),
          })),
          latestAnchor: latestAnchor
            ? {
                provider: latestAnchor.provider,
                merkleRoot: latestAnchor.merkleRoot,
                externalRef: latestAnchor.externalRef,
                externalUrl: latestAnchor.externalUrl,
                anchoredAt: latestAnchor.anchoredAt.toISOString(),
              }
            : null,
        });

        const fmt = String(options.format || 'markdown').toLowerCase();
        const rendered =
          fmt === 'json'
            ? formatLpjJson(report)
            : fmt === 'csv'
              ? formatLpjCsv(report)
              : formatLpjMarkdown(report);

        if (options.out) {
          await writeFile(options.out, rendered, 'utf8');
          console.log(`📄 LPJ (${fmt}) written to ${options.out}`);
          console.log(`   Report SHA-256: ${report.reportHash}`);
        } else {
          console.log(rendered);
        }
      } finally {
        await prisma.$disconnect();
      }
    });

  // STATUS COMMAND
  cli
    .command('status')
    .description('Display ledger, compliance, and anchoring summary')
    .action(async () => {
      const prisma = createPrisma();
      const cfg = loadConfig();
      try {
        const [rows, programsCount, assetsCount, latestAnchor, dbConfig] =
          await Promise.all([
            prisma.ledgerBlock.findMany({ orderBy: { index: 'asc' } }),
            prisma.program.count(),
            prisma.asset.count(),
            prisma.anchorRecord.findFirst({ orderBy: { anchoredAt: 'desc' } }),
            prisma.nazhirConfig.findFirst({ orderBy: { createdAt: 'asc' } }),
          ]);

        const blocks = toCoreBlocks(rows);
        const chain = verifyChain(blocks);
        const summary = computeFinancialSummary(blocks);

        console.log('=== WAQF CHAIN STATUS ===');
        console.log(`Nazhir:        ${dbConfig?.orgName || cfg.nazhir.orgName} (${dbConfig?.orgSlug || cfg.nazhir.orgSlug})`);
        console.log(`Blocks:        ${blocks.length} (${chain.valid ? 'VALID ✅' : `BROKEN at #${chain.brokenAtIndex} ❌`})`);
        console.log(`Programs/Aset: ${programsCount} programs · ${assetsCount} assets`);
        console.log(`Pokok Abadi:   Rp ${summary.totalPrincipalAbadi.toLocaleString('id-ID')}`);
        console.log(`Pokok Temp:    Rp ${summary.totalPrincipalTemporer.toLocaleString('id-ID')}`);
        console.log(`Hasil Kelola:  Rp ${summary.totalYield.toLocaleString('id-ID')}`);
        console.log(`Hak Nazhir:    ${summary.nazhirFeeRatioPct}% (${summary.nazhirFeeCompliant ? 'Patuh <= 10%' : 'Melebihi 10%'})`);
        console.log(`Merkle Root:   ${chain.merkleRoot}`);
        console.log(
          `Latest Anchor: ${latestAnchor ? `${latestAnchor.provider} (${latestAnchor.externalRef})` : 'None'}`
        );
      } finally {
        await prisma.$disconnect();
      }
    });

  return cli;
}
