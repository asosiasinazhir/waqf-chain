import type {
  AnchorRecord,
  AssetItem,
  BlockVerificationResponse,
  ChainVerificationResponse,
  DashboardStatsResponse,
  GovernanceVerificationResult,
  LedgerBlock,
  LpjReportResponse,
  ProgramItem,
  WaqfGovernanceAnchorBundle,
} from './types';

function getServerBaseUrl(): string {
  return (
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:3001'
  );
}

async function fetchJson<T>(
  path: string,
  clientSide = false
): Promise<{ data: T | null; error: string | null }> {
  const baseUrl = clientSide ? '' : getServerBaseUrl();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      cache: 'no-store',
    });
    const json = (await res.json()) as {
      success?: boolean;
      data?: T;
      error?: string;
    };
    if (!res.ok || !json.success) {
      return {
        data: null,
        error: json.error || `HTTP ${res.status}`,
      };
    }
    return { data: json.data ?? null, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server API',
    };
  }
}

export async function getDashboardStats() {
  return fetchJson<DashboardStatsResponse>('/api/v1/dashboard/stats');
}

export async function getBlocks(
  params: {
    limit?: number;
    offset?: number;
    type?: string;
    fundAccount?: string;
    programId?: string;
    q?: string;
  } = {},
  clientSide = false
): Promise<{ blocks: LedgerBlock[]; total: number; error: string | null }> {
  const sp = new URLSearchParams();
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  if (params.type) sp.set('type', params.type);
  if (params.fundAccount) sp.set('fundAccount', params.fundAccount);
  if (params.programId) sp.set('programId', params.programId);
  if (params.q) sp.set('q', params.q);

  const baseUrl = clientSide ? '' : getServerBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/v1/blocks?${sp.toString()}`, {
      cache: 'no-store',
    });
    const json = (await res.json()) as {
      success?: boolean;
      data?: LedgerBlock[];
      meta?: { total?: number };
      error?: string;
    };
    if (!res.ok || !json.success) {
      return { blocks: [], total: 0, error: json.error || `HTTP ${res.status}` };
    }
    return {
      blocks: json.data ?? [],
      total: json.meta?.total ?? (json.data?.length || 0),
      error: null,
    };
  } catch (err) {
    return {
      blocks: [],
      total: 0,
      error: err instanceof Error ? err.message : 'API tidak terjangkau',
    };
  }
}

export async function getPrograms(clientSide = false) {
  return fetchJson<ProgramItem[]>('/api/v1/programs', clientSide);
}

export async function getAssets(clientSide = false) {
  return fetchJson<AssetItem[]>('/api/v1/assets', clientSide);
}

export async function getAnchors(clientSide = false) {
  return fetchJson<AnchorRecord[]>('/api/v1/anchors', clientSide);
}

export async function getChainVerification(clientSide = false) {
  return fetchJson<ChainVerificationResponse>('/api/v1/verify/chain', clientSide);
}

export async function getBlockVerification(hash: string, clientSide = true) {
  return fetchJson<BlockVerificationResponse>(
    `/api/v1/blocks/${encodeURIComponent(hash)}/verify`,
    clientSide
  );
}

export async function getLpjReport(
  params: { from?: string; to?: string } = {},
  clientSide = false
) {
  const sp = new URLSearchParams();
  if (params.from) sp.set('from', params.from);
  if (params.to) sp.set('to', params.to);
  return fetchJson<LpjReportResponse>(`/api/v1/reports/lpj?${sp.toString()}`, clientSide);
}

export async function verifyGovernanceBundleApi(
  bundle: WaqfGovernanceAnchorBundle,
  clientSide = true
): Promise<{
  reachable: boolean;
  httpStatus: number;
  data: GovernanceVerificationResult | null;
  error: string | null;
}> {
  const baseUrl = clientSide ? '' : getServerBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/v1/governance/verify-bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bundle),
      cache: 'no-store',
    });
    const json = (await res.json()) as {
      success?: boolean;
      data?: GovernanceVerificationResult;
      error?: string;
    };
    const reachable = res.status !== 502 && res.status !== 503 && res.status !== 504;
    return {
      reachable,
      httpStatus: res.status,
      data: json.data ?? null,
      error: res.ok && json.success ? null : json.error || `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      reachable: false,
      httpStatus: 0,
      data: null,
      error: err instanceof Error ? err.message : 'API backend tidak terjangkau',
    };
  }
}
