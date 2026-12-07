import { PrismaClient, Prisma } from '@prisma/client';
import {
  GENESIS_PREV_HASH,
  computeBlockHash,
  computeSubLedgerMerkleRoot,
  generateSigningKeyPair,
  getMerkleRoot,
  signBlockHash,
  validateBlockCompliance,
  type BlockData,
  type LedgerBlock as CoreLedgerBlock,
} from '@waqf/core';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding WAQF CHAIN database (ANI / PSAK 112 demo data)...');

  const keypair = generateSigningKeyPair();
  const orgSlug = process.env.NAZHIR_ORG_SLUG || 'ani-demo';

  const existingConfig = await prisma.nazhirConfig.findUnique({
    where: { orgSlug },
  });

  const config = existingConfig
    ? existingConfig
    : await prisma.nazhirConfig.create({
        data: {
          orgName: process.env.NAZHIR_ORG_NAME || 'Asosiasi Nazhir Indonesia — Demo Nazhir',
          orgSlug,
          registrationNumber: process.env.NAZHIR_BWI_REG || '3.3.00001',
          primaryColor: '#10b981',
          secondaryColor: '#0f766e',
          footerText:
            'Kepatuhan UU No. 41/2004, SKKNI 47/2021, dan PSAK 112 — Pokok Wakaf Utuh 100%',
          currency: 'IDR',
          timezone: 'Asia/Jakarta',
          locale: 'id',
          publicKey: keypair.publicKeyPem,
          blockchainAnchor: false,
        },
      });

  const programSeeds = [
    {
      name: 'Wakaf Produktif Agrobisnis Nusantara',
      slug: 'wakaf-agrobisnis',
      type: 'WAKAF_PRODUKTIF' as const,
      targetAmount: new Prisma.Decimal('500000000.00'),
      allocationRatio: { program: 50, reinvestasi: 40, operasional: 10 },
      status: 'ACTIVE' as const,
      description:
        'Pengelolaan lahan greenhouse & rantai pasok pangan syariah untuk pemberdayaan petani mauquf alaih.',
    },
    {
      name: 'Wakaf Pendidikan & Beasiswa Santri',
      slug: 'wakaf-pendidikan',
      type: 'PENDIDIKAN' as const,
      targetAmount: new Prisma.Decimal('250000000.00'),
      allocationRatio: { program: 60, reinvestasi: 30, operasional: 10 },
      status: 'ACTIVE' as const,
      description:
        'Dana abadi & temporer pendidikan vokasi santri dan akademi kompetensi nazhir.',
    },
    {
      name: 'Wakaf Masjid & Klinik Layanan Umat',
      slug: 'wakaf-masjid-klinik',
      type: 'MASJID' as const,
      targetAmount: new Prisma.Decimal('300000000.00'),
      allocationRatio: { program: 65, reinvestasi: 25, operasional: 10 },
      status: 'ACTIVE' as const,
      description:
        'Pengembangan fasilitas ibadah ramah lingkungan dan layanan kesehatan gratis bagi dhuafa.',
    },
  ];

  const programs: Record<string, { id: string; slug: string }> = {};
  for (const p of programSeeds) {
    const record = await prisma.program.upsert({
      where: { slug: p.slug },
      update: {},
      create: p,
    });
    programs[p.slug] = { id: record.id, slug: record.slug };
  }

  const assetSeeds = [
    {
      name: 'Greenhouse Hidroponik Bogor 1.2 Ha',
      slug: 'greenhouse-bogor',
      category: 'FISIK' as const,
      bookValue: new Prisma.Decimal('180000000.00'),
      location: 'Kab. Bogor, Jawa Barat',
      status: 'ACTIVE' as const,
      programId: programs['wakaf-agrobisnis'].id,
    },
    {
      name: 'Sukuk Wakaf Ritel SWR-004 (CWLS)',
      slug: 'sukuk-wakaf-swr004',
      category: 'INVESTASI_SYARIAH' as const,
      bookValue: new Prisma.Decimal('100000000.00'),
      location: 'KSEI / Kemenkeu RI',
      status: 'ACTIVE' as const,
      programId: programs['wakaf-agrobisnis'].id,
    },
    {
      name: 'Deposito Mudharabah LKS-PWU Pendidikan',
      slug: 'deposito-lks-pwu-pendidikan',
      category: 'LIKUID' as const,
      bookValue: new Prisma.Decimal('50000000.00'),
      location: 'Bank Muamalat Indonesia',
      status: 'ACTIVE' as const,
      programId: programs['wakaf-pendidikan'].id,
    },
    {
      name: 'Peralatan Medis Klinik Pratama Wakaf',
      slug: 'alat-medis-klinik-umat',
      category: 'FISIK' as const,
      bookValue: new Prisma.Decimal('45000000.00'),
      location: 'Jakarta Selatan, DKI Jakarta',
      status: 'ACTIVE' as const,
      programId: programs['wakaf-masjid-klinik'].id,
    },
  ];

  for (const asset of assetSeeds) {
    await prisma.asset.upsert({
      where: { slug: asset.slug },
      update: {},
      create: asset,
    });
  }

  const existingBlockCount = await prisma.ledgerBlock.count();
  if (existingBlockCount > 0) {
    console.log(
      `ℹ️  Ledger already contains ${existingBlockCount} blocks. Skipping block seed.`
    );
    return;
  }

  const subLedgerRoot = computeSubLedgerMerkleRoot([
    'qris-001:200000:wakif-a',
    'qris-002:250000:wakif-b',
    'qris-003:500000:wakif-c',
  ]);

  const rawBlocks: Array<{ timestamp: Date; data: BlockData }> = [
    {
      timestamp: new Date('2026-01-10T08:00:00.000Z'),
      data: {
        type: 'INCOME',
        programId: programs['wakaf-agrobisnis'].id,
        amount: 100_000_000,
        currency: 'IDR',
        fundAccount: 'WAKAF_ABADI',
        source: 'LKS-PWU BSI',
        description: 'Penerimaan wakaf uang abadi untuk modal produktif agrobisnis',
        ikrar: {
          wakifName: 'H. Ahmad Dahlan',
          aiwNumber: 'AIW/JKT/2026/001',
          akadType: 'WAKAF_UANG_ABADI',
          lksPwuCode: 'BSI-PWU-01',
          declaredAt: '2026-01-10T08:00:00.000Z',
        },
        mdrIntegrity: {
          grossAmount: 100_000_000,
          gatewayFee: 700_000,
          subsidyAmount: 700_000,
          subsidySourceAccount: 'INFAK_TALANGAN',
          netPrincipalAmount: 100_000_000,
        },
      },
    },
    {
      timestamp: new Date('2026-01-15T09:30:00.000Z'),
      data: {
        type: 'INCOME',
        programId: programs['wakaf-pendidikan'].id,
        amount: 50_000_000,
        currency: 'IDR',
        fundAccount: 'WAKAF_TEMPORER',
        source: 'LKS-PWU Bank Muamalat',
        description: 'Wakaf uang temporer 5 tahun untuk beasiswa santri vokasi',
        ikrar: {
          wakifName: 'Dr. Siti Aminah',
          aiwNumber: 'SWU/BDG/2026/014',
          akadType: 'WAKAF_UANG_TEMPORER',
          lksPwuCode: 'MUAMALAT-PWU-02',
          declaredAt: '2026-01-15T09:30:00.000Z',
          durationMonths: 60,
        },
      },
    },
    {
      timestamp: new Date('2026-01-20T17:00:00.000Z'),
      data: {
        type: 'BATCH_SETTLEMENT',
        programId: programs['wakaf-masjid-klinik'].id,
        amount: 25_000_000,
        currency: 'IDR',
        fundAccount: 'WAKAF_ABADI',
        source: 'QRIS CRM Batch Settlement',
        description: 'Rekonsiliasi harian 125 transaksi mikro wakaf melalui QRIS',
        batchSettlement: {
          batchId: 'QRIS-2026-01-20',
          settlementDate: '2026-01-20',
          bankReference: 'BSI-SETTLE-20260120-881',
          itemCount: 125,
          subLedgerMerkleRoot: subLedgerRoot,
          totalAmount: 25_000_000,
        },
        mdrIntegrity: {
          grossAmount: 25_000_000,
          gatewayFee: 175_000,
          subsidyAmount: 175_000,
          subsidySourceAccount: 'INFAK_TALANGAN',
          netPrincipalAmount: 25_000_000,
        },
      },
    },
    {
      timestamp: new Date('2026-01-20T17:15:00.000Z'),
      data: {
        type: 'MDR_SUBSIDY',
        programId: programs['wakaf-agrobisnis'].id,
        amount: 875_000,
        currency: 'IDR',
        fundAccount: 'INFAK_TALANGAN',
        source: 'Dana Infak Operasional ANI',
        description:
          'Talangan otomatis subsidi MDR payment gateway agar pokok wakaf tetap utuh 100%',
      },
    },
    {
      timestamp: new Date('2026-02-05T10:00:00.000Z'),
      data: {
        type: 'YIELD',
        programId: programs['wakaf-agrobisnis'].id,
        amount: 12_500_000,
        currency: 'IDR',
        fundAccount: 'HASIL_PENGELOLAAN',
        source: 'Panen Greenhouse & Kupon SWR-004',
        description: 'Bagi hasil pengelolaan aset produktif agrobisnis dan sukuk wakaf',
      },
    },
    {
      timestamp: new Date('2026-02-12T11:00:00.000Z'),
      data: {
        type: 'YIELD',
        programId: programs['wakaf-pendidikan'].id,
        amount: 7_000_000,
        currency: 'IDR',
        fundAccount: 'HASIL_PENGELOLAAN',
        source: 'Bagi Hasil Deposito Syariah LKS-PWU',
        description: 'Imbal hasil pengelolaan dana wakaf pendidikan',
      },
    },
    {
      timestamp: new Date('2026-02-18T14:30:00.000Z'),
      data: {
        type: 'ALLOCATION',
        programId: programs['wakaf-masjid-klinik'].id,
        amount: 10_000_000,
        currency: 'IDR',
        fundAccount: 'HASIL_PENGELOLAAN',
        source: 'Penyaluran Mauquf Alaih',
        description: 'Penyaluran layanan klinik dhuafa dan subsidi operasional masjid hijau',
      },
    },
    {
      timestamp: new Date('2026-02-25T16:00:00.000Z'),
      data: {
        type: 'EXPENSE',
        programId: programs['wakaf-agrobisnis'].id,
        amount: 1_800_000,
        currency: 'IDR',
        fundAccount: 'OPERASIONAL_NAZHIR',
        source: 'Bagian Hak Nazhir (9.23% <= 10%)',
        description: 'Biaya audit kepatuhan PSAK 112 dan pengelolaan administratif nazhir',
      },
    },
  ];

  const seededBlocks: CoreLedgerBlock[] = [];
  let prevHash = GENESIS_PREV_HASH;

  for (let i = 0; i < rawBlocks.length; i++) {
    const item = rawBlocks[i];
    const check = validateBlockCompliance(item.data);
    if (!check.compliant) {
      throw new Error(
        `Seed block #${i} failed compliance: ${check.errors.map((e) => e.message).join('; ')}`
      );
    }

    const hash = computeBlockHash(i, prevHash, item.data, item.timestamp);
    const signature = existingConfig
      ? null
      : signBlockHash(hash, keypair.privateKeyPem);

    const coreBlock: CoreLedgerBlock = {
      id: `seed-${i}`,
      index: i,
      prevHash,
      data: item.data,
      hash,
      timestamp: item.timestamp,
      signature,
    };
    seededBlocks.push(coreBlock);
    const runningMerkleRoot = getMerkleRoot(seededBlocks);

    await prisma.ledgerBlock.create({
      data: {
        index: i,
        prevHash,
        data: item.data as unknown as Prisma.InputJsonValue,
        hash,
        timestamp: item.timestamp,
        signature,
        merkleRoot: runningMerkleRoot,
        programId: item.data.programId,
        blockType: item.data.type,
        fundAccount: item.data.fundAccount ?? null,
      },
    });

    prevHash = hash;
  }

  const finalMerkleRoot = getMerkleRoot(seededBlocks);

  await prisma.anchorRecord.create({
    data: {
      merkleRoot: finalMerkleRoot,
      fromBlockIndex: 0,
      toBlockIndex: seededBlocks.length - 1,
      blockCount: seededBlocks.length,
      provider: 'FILE',
      externalRef: `seed-anchor:${finalMerkleRoot.slice(0, 16)}`,
      payload: {
        orgSlug: config.orgSlug,
        merkleRoot: finalMerkleRoot,
        blockCount: seededBlocks.length,
        anchoredBy: 'seed',
      },
    },
  });

  console.log(
    `✅ Seeded ${seededBlocks.length} blocks, 3 programs, 4 assets, and 1 anchor record.`
  );
  console.log(`   Merkle Root: ${finalMerkleRoot}`);
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
