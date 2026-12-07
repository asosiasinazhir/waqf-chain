export type AnchorTargetProvider = 'FILE' | 'GITHUB' | 'POLYGON';

export interface AnchorPayload {
  version: '1.0';
  orgSlug: string;
  merkleRoot: string;
  fromBlockIndex: number;
  toBlockIndex: number;
  blockCount: number;
  latestBlockHash: string;
  timestamp: string;
}

export interface AnchorResult {
  provider: AnchorTargetProvider;
  externalRef: string;
  externalUrl?: string;
  payload: AnchorPayload;
  anchoredAt: Date;
}

export interface AnchorVerification {
  valid: boolean;
  reason?: string;
  expectedRoot: string;
  actualRoot: string;
}

export interface AnchorProvider {
  readonly provider: AnchorTargetProvider;
  anchor(payload: AnchorPayload): Promise<AnchorResult>;
}
