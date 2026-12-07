-- CreateEnum
CREATE TYPE "ProgramType" AS ENUM ('WAKAF_PRODUKTIF', 'PENDIDIKAN', 'MASJID', 'CSR', 'UMUM');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'ARCHIVED', 'DRAFT');

-- CreateEnum
CREATE TYPE "AssetCategory" AS ENUM ('FISIK', 'LIKUID', 'INVESTASI_SYARIAH');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('ACTIVE', 'DISPOSED', 'PENDING');

-- CreateEnum
CREATE TYPE "AnchorTarget" AS ENUM ('FILE', 'GITHUB', 'POLYGON');

-- CreateTable
CREATE TABLE "LedgerBlock" (
    "id" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "prevHash" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "hash" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signature" TEXT,
    "merkleRoot" TEXT,
    "programId" TEXT,
    "blockType" TEXT,
    "fundAccount" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Program" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "ProgramType" NOT NULL DEFAULT 'WAKAF_PRODUKTIF',
    "allocationRatio" JSONB NOT NULL DEFAULT '{"program":50,"reinvestasi":40,"operasional":10}',
    "targetAmount" DECIMAL(18,2),
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Program_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" "AssetCategory" NOT NULL DEFAULT 'LIKUID',
    "bookValue" DECIMAL(18,2) NOT NULL,
    "location" TEXT,
    "evidenceUrl" TEXT,
    "status" "AssetStatus" NOT NULL DEFAULT 'ACTIVE',
    "programId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NazhirConfig" (
    "id" TEXT NOT NULL,
    "orgName" TEXT NOT NULL,
    "orgSlug" TEXT NOT NULL,
    "registrationNumber" TEXT,
    "logoUrl" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#16a34a',
    "secondaryColor" TEXT NOT NULL DEFAULT '#0f766e',
    "footerText" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'IDR',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "locale" TEXT NOT NULL DEFAULT 'id',
    "gitRepo" TEXT,
    "publicKey" TEXT,
    "blockchainAnchor" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NazhirConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnchorRecord" (
    "id" TEXT NOT NULL,
    "merkleRoot" TEXT NOT NULL,
    "fromBlockIndex" INTEGER NOT NULL,
    "toBlockIndex" INTEGER NOT NULL,
    "blockCount" INTEGER NOT NULL,
    "provider" "AnchorTarget" NOT NULL,
    "externalRef" TEXT NOT NULL,
    "externalUrl" TEXT,
    "payload" JSONB,
    "anchoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnchorRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LedgerBlock_index_key" ON "LedgerBlock"("index");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerBlock_hash_key" ON "LedgerBlock"("hash");

-- CreateIndex
CREATE INDEX "LedgerBlock_index_idx" ON "LedgerBlock"("index");

-- CreateIndex
CREATE INDEX "LedgerBlock_hash_idx" ON "LedgerBlock"("hash");

-- CreateIndex
CREATE INDEX "LedgerBlock_timestamp_idx" ON "LedgerBlock"("timestamp");

-- CreateIndex
CREATE INDEX "LedgerBlock_programId_idx" ON "LedgerBlock"("programId");

-- CreateIndex
CREATE INDEX "LedgerBlock_blockType_idx" ON "LedgerBlock"("blockType");

-- CreateIndex
CREATE UNIQUE INDEX "Program_slug_key" ON "Program"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_slug_key" ON "Asset"("slug");

-- CreateIndex
CREATE INDEX "Asset_programId_idx" ON "Asset"("programId");

-- CreateIndex
CREATE UNIQUE INDEX "NazhirConfig_orgSlug_key" ON "NazhirConfig"("orgSlug");

-- CreateIndex
CREATE INDEX "AnchorRecord_merkleRoot_idx" ON "AnchorRecord"("merkleRoot");

-- CreateIndex
CREATE INDEX "AnchorRecord_anchoredAt_idx" ON "AnchorRecord"("anchoredAt");

-- AddForeignKey
ALTER TABLE "LedgerBlock" ADD CONSTRAINT "LedgerBlock_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE SET NULL ON UPDATE CASCADE;

