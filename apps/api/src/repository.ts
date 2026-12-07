import { randomUUID } from 'node:crypto';
import {
  GENESIS_PREV_HASH,
  computeBlockHash,
  getMerkleRoot,
  signBlockHash,
  type BlockData,
  type LedgerBlock as CoreLedgerBlock,
} from '@waqf/core';
import { Prisma, type PrismaClient } from '@waqf/prisma';

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export interface BlockDTO extends CoreLedgerBlock {
  programId?: string | null;
  blockType?: string | null;
  fundAccount?: string | null;
  createdAt: Date;
}

export interface ProgramDTO {
  id: string;
  name: string;
  slug: string;
  type: 'WAKAF_PRODUKTIF' | 'PENDIDIKAN' | 'MASJID' | 'CSR' | 'UMUM';
  allocationRatio: { program: number; reinvestasi: number; operasional: number };
  targetAmount: number | null;
  status: 'ACTIVE' | 'ARCHIVED' | 'DRAFT';
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetDTO {
  id: string;
  name: string;
  slug: string;
  category: 'FISIK' | 'LIKUID' | 'INVESTASI_SYARIAH';
  bookValue: number;
  location: string | null;
  evidenceUrl: string | null;
  status: 'ACTIVE' | 'DISPOSED' | 'PENDING';
  programId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NazhirConfigDTO {
  id: string;
  orgName: string;
  orgSlug: string;
  registrationNumber: string | null;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  footerText: string | null;
  currency: string;
  timezone: string;
  locale: string;
  gitRepo: string | null;
  publicKey: string | null;
  blockchainAnchor: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AnchorRecordDTO {
  id: string;
  merkleRoot: string;
  fromBlockIndex: number;
  toBlockIndex: number;
  blockCount: number;
  provider: 'FILE' | 'GITHUB' | 'POLYGON';
  externalRef: string;
  externalUrl: string | null;
  payload: unknown;
  anchoredAt: Date;
  createdAt: Date;
}

export interface BlockFilter {
  limit: number;
  offset: number;
  programId?: string;
  type?: string;
  fundAccount?: string;
  q?: string;
}

export interface CreateProgramInput {
  name: string;
  slug: string;
  type: ProgramDTO['type'];
  allocationRatio: ProgramDTO['allocationRatio'];
  targetAmount?: number | null;
  status: ProgramDTO['status'];
  description?: string | null;
}

export type UpdateProgramInput = Partial<Omit<CreateProgramInput, 'slug'>>;

export interface CreateAssetInput {
  name: string;
  slug: string;
  category: AssetDTO['category'];
  bookValue: number;
  location?: string | null;
  evidenceUrl?: string | null;
  status: AssetDTO['status'];
  programId?: string | null;
}

export type UpdateAssetInput = Partial<Omit<CreateAssetInput, 'slug'>>;

export interface UpdateConfigInput {
  orgName: string;
  orgSlug: string;
  registrationNumber?: string | null;
  logoUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  footerText?: string | null;
  currency?: string;
  timezone?: string;
  locale?: string;
  gitRepo?: string | null;
  publicKey?: string | null;
  blockchainAnchor?: boolean;
}

export interface CreateAnchorInput {
  merkleRoot: string;
  fromBlockIndex: number;
  toBlockIndex: number;
  blockCount: number;
  provider: 'FILE' | 'GITHUB' | 'POLYGON';
  externalRef: string;
  externalUrl?: string | null;
  payload?: unknown;
  anchoredAt: Date;
}

export interface LedgerRepository {
  getConfig(): Promise<NazhirConfigDTO | null>;
  upsertConfig(input: UpdateConfigInput): Promise<NazhirConfigDTO>;
  listAllBlocksOrdered(): Promise<BlockDTO[]>;
  listBlocks(filter: BlockFilter): Promise<{ blocks: BlockDTO[]; total: number }>;
  findBlockByHash(hash: string): Promise<BlockDTO | null>;
  appendBlock(input: { data: BlockData; signingPrivateKey?: string }): Promise<BlockDTO>;
  listPrograms(includeArchived?: boolean): Promise<ProgramDTO[]>;
  findProgramById(id: string): Promise<ProgramDTO | null>;
  findProgramBySlug(slug: string): Promise<ProgramDTO | null>;
  createProgram(input: CreateProgramInput): Promise<ProgramDTO>;
  updateProgram(id: string, input: UpdateProgramInput): Promise<ProgramDTO | null>;
  listAssets(programId?: string): Promise<AssetDTO[]>;
  createAsset(input: CreateAssetInput): Promise<AssetDTO>;
  updateAsset(id: string, input: UpdateAssetInput): Promise<AssetDTO | null>;
  listAnchors(limit?: number): Promise<AnchorRecordDTO[]>;
  getLatestAnchor(): Promise<AnchorRecordDTO | null>;
  createAnchorRecord(input: CreateAnchorInput): Promise<AnchorRecordDTO>;
}

function toBlockDTO(row: {
  id: string;
  index: number;
  prevHash: string;
  data: unknown;
  hash: string;
  timestamp: Date;
  signature: string | null;
  merkleRoot: string | null;
  programId: string | null;
  blockType: string | null;
  fundAccount: string | null;
  createdAt: Date;
}): BlockDTO {
  return {
    id: row.id,
    index: row.index,
    prevHash: row.prevHash,
    data: row.data as BlockData,
    hash: row.hash,
    timestamp: row.timestamp,
    signature: row.signature,
    merkleRoot: row.merkleRoot,
    programId: row.programId,
    blockType: row.blockType,
    fundAccount: row.fundAccount,
    createdAt: row.createdAt,
  };
}

function toProgramDTO(row: {
  id: string;
  name: string;
  slug: string;
  type: ProgramDTO['type'];
  allocationRatio: unknown;
  targetAmount: { toNumber(): number } | number | null;
  status: ProgramDTO['status'];
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ProgramDTO {
  const ratio = row.allocationRatio as ProgramDTO['allocationRatio'];
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    type: row.type,
    allocationRatio: ratio,
    targetAmount:
      row.targetAmount === null
        ? null
        : typeof row.targetAmount === 'number'
          ? row.targetAmount
          : row.targetAmount.toNumber(),
    status: row.status,
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toAssetDTO(row: {
  id: string;
  name: string;
  slug: string;
  category: AssetDTO['category'];
  bookValue: { toNumber(): number } | number;
  location: string | null;
  evidenceUrl: string | null;
  status: AssetDTO['status'];
  programId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AssetDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    bookValue:
      typeof row.bookValue === 'number' ? row.bookValue : row.bookValue.toNumber(),
    location: row.location,
    evidenceUrl: row.evidenceUrl,
    status: row.status,
    programId: row.programId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function handlePrismaError(err: unknown, conflictMsg: string): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new ConflictError(conflictMsg);
  }
  throw err;
}

export class PrismaLedgerRepository implements LedgerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getConfig(): Promise<NazhirConfigDTO | null> {
    return this.prisma.nazhirConfig.findFirst({ orderBy: { createdAt: 'asc' } });
  }

  async upsertConfig(input: UpdateConfigInput): Promise<NazhirConfigDTO> {
    const existing = await this.prisma.nazhirConfig.findUnique({
      where: { orgSlug: input.orgSlug },
    });
    if (existing) {
      return this.prisma.nazhirConfig.update({
        where: { id: existing.id },
        data: input,
      });
    }
    return this.prisma.nazhirConfig.create({
      data: {
        orgName: input.orgName,
        orgSlug: input.orgSlug,
        registrationNumber: input.registrationNumber ?? null,
        logoUrl: input.logoUrl ?? null,
        primaryColor: input.primaryColor ?? '#16a34a',
        secondaryColor: input.secondaryColor ?? '#0f766e',
        footerText: input.footerText ?? null,
        currency: input.currency ?? 'IDR',
        timezone: input.timezone ?? 'Asia/Jakarta',
        locale: input.locale ?? 'id',
        gitRepo: input.gitRepo ?? null,
        publicKey: input.publicKey ?? null,
        blockchainAnchor: input.blockchainAnchor ?? false,
      },
    });
  }

  async listAllBlocksOrdered(): Promise<BlockDTO[]> {
    const rows = await this.prisma.ledgerBlock.findMany({
      orderBy: { index: 'asc' },
    });
    return rows.map(toBlockDTO);
  }

  async listBlocks(
    filter: BlockFilter
  ): Promise<{ blocks: BlockDTO[]; total: number }> {
    const where: Prisma.LedgerBlockWhereInput = {};
    if (filter.programId) where.programId = filter.programId;
    if (filter.type) where.blockType = filter.type;
    if (filter.fundAccount) where.fundAccount = filter.fundAccount;
    if (filter.q) {
      where.OR = [
        { hash: { contains: filter.q, mode: 'insensitive' } },
        { prevHash: { contains: filter.q, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.ledgerBlock.findMany({
        where,
        orderBy: { index: 'desc' },
        take: filter.limit,
        skip: filter.offset,
      }),
      this.prisma.ledgerBlock.count({ where }),
    ]);

    return { blocks: rows.map(toBlockDTO), total };
  }

  async findBlockByHash(hash: string): Promise<BlockDTO | null> {
    const row = await this.prisma.ledgerBlock.findUnique({ where: { hash } });
    return row ? toBlockDTO(row) : null;
  }

  async appendBlock(input: {
    data: BlockData;
    signingPrivateKey?: string;
  }): Promise<BlockDTO> {
    return this.prisma.$transaction(
      async (tx) => {
        const prog = await tx.program.findUnique({
          where: { id: input.data.programId },
          select: { id: true },
        });
        if (!prog) {
          throw new NotFoundError(`Program '${input.data.programId}' not found.`);
        }

        if (input.data.type === 'CORRECTION' && input.data.correctionOfHash) {
          const target = await tx.ledgerBlock.findUnique({
            where: { hash: input.data.correctionOfHash },
            select: { id: true },
          });
          if (!target) {
            throw new NotFoundError(
              `Correction target block '${input.data.correctionOfHash}' not found.`
            );
          }
        }

        const existingBlocks = await tx.ledgerBlock.findMany({
          orderBy: { index: 'asc' },
        });
        const lastBlock =
          existingBlocks.length > 0
            ? existingBlocks[existingBlocks.length - 1]
            : null;
        const index = lastBlock ? lastBlock.index + 1 : 0;
        const prevHash = lastBlock ? lastBlock.hash : GENESIS_PREV_HASH;
        const timestamp = new Date();
        const hash = computeBlockHash(index, prevHash, input.data, timestamp);
        const signature = input.signingPrivateKey
          ? signBlockHash(hash, input.signingPrivateKey)
          : null;

        const nextCoreChain: CoreLedgerBlock[] = [
          ...existingBlocks.map(toBlockDTO),
          {
            id: 'pending',
            index,
            prevHash,
            data: input.data,
            hash,
            timestamp,
            signature,
          },
        ];
        const merkleRoot = getMerkleRoot(nextCoreChain);

        const created = await tx.ledgerBlock.create({
          data: {
            index,
            prevHash,
            data: input.data as unknown as Prisma.InputJsonValue,
            hash,
            timestamp,
            signature,
            merkleRoot,
            programId: input.data.programId,
            blockType: input.data.type,
            fundAccount: input.data.fundAccount ?? null,
          },
        });

        return toBlockDTO(created);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }

  async listPrograms(includeArchived = false): Promise<ProgramDTO[]> {
    const rows = await this.prisma.program.findMany({
      where: includeArchived ? undefined : { status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toProgramDTO);
  }

  async findProgramById(id: string): Promise<ProgramDTO | null> {
    const row = await this.prisma.program.findUnique({ where: { id } });
    return row ? toProgramDTO(row) : null;
  }

  async findProgramBySlug(slug: string): Promise<ProgramDTO | null> {
    const row = await this.prisma.program.findUnique({ where: { slug } });
    return row ? toProgramDTO(row) : null;
  }

  async createProgram(input: CreateProgramInput): Promise<ProgramDTO> {
    try {
      const created = await this.prisma.program.create({
        data: {
          name: input.name,
          slug: input.slug,
          type: input.type,
          allocationRatio: input.allocationRatio as unknown as Prisma.InputJsonValue,
          targetAmount:
            input.targetAmount !== undefined && input.targetAmount !== null
              ? new Prisma.Decimal(input.targetAmount)
              : null,
          status: input.status,
          description: input.description ?? null,
        },
      });
      return toProgramDTO(created);
    } catch (err) {
      handlePrismaError(err, `Program with slug '${input.slug}' already exists.`);
    }
  }

  async updateProgram(
    id: string,
    input: UpdateProgramInput
  ): Promise<ProgramDTO | null> {
    const existing = await this.prisma.program.findUnique({ where: { id } });
    if (!existing) return null;

    const updated = await this.prisma.program.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.allocationRatio !== undefined
          ? {
              allocationRatio:
                input.allocationRatio as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(input.targetAmount !== undefined
          ? {
              targetAmount:
                input.targetAmount === null
                  ? null
                  : new Prisma.Decimal(input.targetAmount),
            }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
    });
    return toProgramDTO(updated);
  }

  async listAssets(programId?: string): Promise<AssetDTO[]> {
    const rows = await this.prisma.asset.findMany({
      where: programId ? { programId } : undefined,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toAssetDTO);
  }

  async createAsset(input: CreateAssetInput): Promise<AssetDTO> {
    if (input.programId) {
      const prog = await this.prisma.program.findUnique({
        where: { id: input.programId },
        select: { id: true },
      });
      if (!prog) {
        throw new NotFoundError(`Program '${input.programId}' not found.`);
      }
    }
    try {
      const created = await this.prisma.asset.create({
        data: {
          name: input.name,
          slug: input.slug,
          category: input.category,
          bookValue: new Prisma.Decimal(input.bookValue),
          location: input.location ?? null,
          evidenceUrl: input.evidenceUrl ?? null,
          status: input.status,
          programId: input.programId ?? null,
        },
      });
      return toAssetDTO(created);
    } catch (err) {
      handlePrismaError(err, `Asset with slug '${input.slug}' already exists.`);
    }
  }

  async updateAsset(id: string, input: UpdateAssetInput): Promise<AssetDTO | null> {
    const existing = await this.prisma.asset.findUnique({ where: { id } });
    if (!existing) return null;

    if (input.programId) {
      const prog = await this.prisma.program.findUnique({
        where: { id: input.programId },
        select: { id: true },
      });
      if (!prog) {
        throw new NotFoundError(`Program '${input.programId}' not found.`);
      }
    }

    const updated = await this.prisma.asset.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.bookValue !== undefined
          ? { bookValue: new Prisma.Decimal(input.bookValue) }
          : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.evidenceUrl !== undefined ? { evidenceUrl: input.evidenceUrl } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.programId !== undefined ? { programId: input.programId } : {}),
      },
    });
    return toAssetDTO(updated);
  }

  async listAnchors(limit = 20): Promise<AnchorRecordDTO[]> {
    return this.prisma.anchorRecord.findMany({
      orderBy: { anchoredAt: 'desc' },
      take: limit,
    });
  }

  async getLatestAnchor(): Promise<AnchorRecordDTO | null> {
    return this.prisma.anchorRecord.findFirst({
      orderBy: { anchoredAt: 'desc' },
    });
  }

  async createAnchorRecord(input: CreateAnchorInput): Promise<AnchorRecordDTO> {
    return this.prisma.anchorRecord.create({
      data: {
        merkleRoot: input.merkleRoot,
        fromBlockIndex: input.fromBlockIndex,
        toBlockIndex: input.toBlockIndex,
        blockCount: input.blockCount,
        provider: input.provider,
        externalRef: input.externalRef,
        externalUrl: input.externalUrl ?? null,
        payload:
          input.payload !== undefined
            ? (input.payload as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        anchoredAt: input.anchoredAt,
      },
    });
  }
}

export class InMemoryLedgerRepository implements LedgerRepository {
  public config: NazhirConfigDTO | null = null;
  public blocks: BlockDTO[] = [];
  public programs: ProgramDTO[] = [];
  public assets: AssetDTO[] = [];
  public anchors: AnchorRecordDTO[] = [];

  async getConfig(): Promise<NazhirConfigDTO | null> {
    return this.config;
  }

  async upsertConfig(input: UpdateConfigInput): Promise<NazhirConfigDTO> {
    const now = new Date();
    this.config = {
      id: this.config?.id || randomUUID(),
      orgName: input.orgName,
      orgSlug: input.orgSlug,
      registrationNumber: input.registrationNumber ?? null,
      logoUrl: input.logoUrl ?? null,
      primaryColor: input.primaryColor ?? '#16a34a',
      secondaryColor: input.secondaryColor ?? '#0f766e',
      footerText: input.footerText ?? null,
      currency: input.currency ?? 'IDR',
      timezone: input.timezone ?? 'Asia/Jakarta',
      locale: input.locale ?? 'id',
      gitRepo: input.gitRepo ?? null,
      publicKey: input.publicKey ?? null,
      blockchainAnchor: input.blockchainAnchor ?? false,
      createdAt: this.config?.createdAt || now,
      updatedAt: now,
    };
    return this.config;
  }

  async listAllBlocksOrdered(): Promise<BlockDTO[]> {
    return [...this.blocks].sort((a, b) => a.index - b.index);
  }

  async listBlocks(
    filter: BlockFilter
  ): Promise<{ blocks: BlockDTO[]; total: number }> {
    let filtered = [...this.blocks];
    if (filter.programId) {
      filtered = filtered.filter((b) => b.programId === filter.programId);
    }
    if (filter.type) {
      filtered = filtered.filter((b) => b.blockType === filter.type);
    }
    if (filter.fundAccount) {
      filtered = filtered.filter((b) => b.fundAccount === filter.fundAccount);
    }
    if (filter.q) {
      const needle = filter.q.toLowerCase();
      filtered = filtered.filter(
        (b) =>
          b.hash.toLowerCase().includes(needle) ||
          b.prevHash.toLowerCase().includes(needle) ||
          (b.data.description || '').toLowerCase().includes(needle) ||
          (b.data.source || '').toLowerCase().includes(needle)
      );
    }
    filtered.sort((a, b) => b.index - a.index);
    return {
      blocks: filtered.slice(filter.offset, filter.offset + filter.limit),
      total: filtered.length,
    };
  }

  async findBlockByHash(hash: string): Promise<BlockDTO | null> {
    return this.blocks.find((b) => b.hash === hash) ?? null;
  }

  async appendBlock(input: {
    data: BlockData;
    signingPrivateKey?: string;
  }): Promise<BlockDTO> {
    const prog = this.programs.find((p) => p.id === input.data.programId);
    if (!prog) {
      throw new NotFoundError(`Program '${input.data.programId}' not found.`);
    }

    if (input.data.type === 'CORRECTION' && input.data.correctionOfHash) {
      const target = this.blocks.find((b) => b.hash === input.data.correctionOfHash);
      if (!target) {
        throw new NotFoundError(
          `Correction target block '${input.data.correctionOfHash}' not found.`
        );
      }
    }

    const ordered = await this.listAllBlocksOrdered();
    const last = ordered.length > 0 ? ordered[ordered.length - 1] : null;
    const index = last ? last.index + 1 : 0;
    const prevHash = last ? last.hash : GENESIS_PREV_HASH;
    const timestamp = new Date();
    const hash = computeBlockHash(index, prevHash, input.data, timestamp);
    const signature = input.signingPrivateKey
      ? signBlockHash(hash, input.signingPrivateKey)
      : null;

    const draft: BlockDTO = {
      id: randomUUID(),
      index,
      prevHash,
      data: structuredClone(input.data),
      hash,
      timestamp,
      signature,
      merkleRoot: null,
      programId: input.data.programId,
      blockType: input.data.type,
      fundAccount: input.data.fundAccount ?? null,
      createdAt: timestamp,
    };

    const nextChain = [...ordered, draft];
    draft.merkleRoot = getMerkleRoot(nextChain);
    this.blocks.push(draft);
    return draft;
  }

  async listPrograms(includeArchived = false): Promise<ProgramDTO[]> {
    return this.programs
      .filter((p) => includeArchived || p.status === 'ACTIVE')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findProgramById(id: string): Promise<ProgramDTO | null> {
    return this.programs.find((p) => p.id === id) ?? null;
  }

  async findProgramBySlug(slug: string): Promise<ProgramDTO | null> {
    return this.programs.find((p) => p.slug === slug) ?? null;
  }

  async createProgram(input: CreateProgramInput): Promise<ProgramDTO> {
    if (this.programs.some((p) => p.slug === input.slug)) {
      throw new ConflictError(`Program with slug '${input.slug}' already exists.`);
    }
    const now = new Date();
    const prog: ProgramDTO = {
      id: randomUUID(),
      name: input.name,
      slug: input.slug,
      type: input.type,
      allocationRatio: input.allocationRatio,
      targetAmount: input.targetAmount ?? null,
      status: input.status,
      description: input.description ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.programs.push(prog);
    return prog;
  }

  async updateProgram(
    id: string,
    input: UpdateProgramInput
  ): Promise<ProgramDTO | null> {
    const idx = this.programs.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const prev = this.programs[idx];
    const updated: ProgramDTO = {
      ...prev,
      ...input,
      targetAmount:
        input.targetAmount !== undefined ? input.targetAmount : prev.targetAmount,
      description:
        input.description !== undefined ? input.description : prev.description,
      updatedAt: new Date(),
    };
    this.programs[idx] = updated;
    return updated;
  }

  async listAssets(programId?: string): Promise<AssetDTO[]> {
    return this.assets
      .filter((a) => !programId || a.programId === programId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async createAsset(input: CreateAssetInput): Promise<AssetDTO> {
    if (this.assets.some((a) => a.slug === input.slug)) {
      throw new ConflictError(`Asset with slug '${input.slug}' already exists.`);
    }
    if (input.programId && !this.programs.some((p) => p.id === input.programId)) {
      throw new NotFoundError(`Program '${input.programId}' not found.`);
    }
    const now = new Date();
    const asset: AssetDTO = {
      id: randomUUID(),
      name: input.name,
      slug: input.slug,
      category: input.category,
      bookValue: input.bookValue,
      location: input.location ?? null,
      evidenceUrl: input.evidenceUrl ?? null,
      status: input.status,
      programId: input.programId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.assets.push(asset);
    return asset;
  }

  async updateAsset(id: string, input: UpdateAssetInput): Promise<AssetDTO | null> {
    const idx = this.assets.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    if (input.programId && !this.programs.some((p) => p.id === input.programId)) {
      throw new NotFoundError(`Program '${input.programId}' not found.`);
    }
    const prev = this.assets[idx];
    const updated: AssetDTO = {
      ...prev,
      ...input,
      updatedAt: new Date(),
    };
    this.assets[idx] = updated;
    return updated;
  }

  async listAnchors(limit = 20): Promise<AnchorRecordDTO[]> {
    return [...this.anchors]
      .sort((a, b) => b.anchoredAt.getTime() - a.anchoredAt.getTime())
      .slice(0, limit);
  }

  async getLatestAnchor(): Promise<AnchorRecordDTO | null> {
    const list = await this.listAnchors(1);
    return list[0] ?? null;
  }

  async createAnchorRecord(input: CreateAnchorInput): Promise<AnchorRecordDTO> {
    const record: AnchorRecordDTO = {
      id: randomUUID(),
      merkleRoot: input.merkleRoot,
      fromBlockIndex: input.fromBlockIndex,
      toBlockIndex: input.toBlockIndex,
      blockCount: input.blockCount,
      provider: input.provider,
      externalRef: input.externalRef,
      externalUrl: input.externalUrl ?? null,
      payload: input.payload ?? null,
      anchoredAt: input.anchoredAt,
      createdAt: new Date(),
    };
    this.anchors.push(record);
    return record;
  }
}
