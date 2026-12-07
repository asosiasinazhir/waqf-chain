import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { sha256 } from '@waqf/core';
import type { AnchorPayload, AnchorProvider, AnchorResult } from '../types.js';

export interface FileAnchorEntry extends AnchorPayload {
  anchoredAt: string;
  receiptHash: string;
}

export class FileAnchorProvider implements AnchorProvider {
  readonly provider = 'FILE' as const;

  constructor(private readonly filePath: string) {}

  async anchor(payload: AnchorPayload): Promise<AnchorResult> {
    const anchoredAt = new Date();
    const body = JSON.stringify({
      ...payload,
      anchoredAt: anchoredAt.toISOString(),
    });
    const receiptHash = sha256(body);
    const entry: FileAnchorEntry = {
      ...payload,
      anchoredAt: anchoredAt.toISOString(),
      receiptHash,
    };

    await mkdir(dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, JSON.stringify(entry) + '\n', 'utf8');

    return {
      provider: this.provider,
      externalRef: `file:${receiptHash.slice(0, 24)}`,
      payload,
      anchoredAt,
    };
  }

  async readAll(): Promise<FileAnchorEntry[]> {
    try {
      const content = await readFile(this.filePath, 'utf8');
      return content
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line) as FileAnchorEntry);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  async readLatest(): Promise<FileAnchorEntry | null> {
    const entries = await this.readAll();
    return entries.length > 0 ? entries[entries.length - 1] : null;
  }
}
