import type { AnchorPayload, AnchorProvider, AnchorResult } from '../types.js';

export interface GitHubAnchorOptions {
  token: string;
  owner: string;
  repo: string;
  branch?: string;
  fetchFn?: typeof fetch;
}

interface GitHubContentPutResponse {
  content?: {
    html_url?: string;
    path?: string;
  };
  commit?: {
    sha?: string;
    html_url?: string;
  };
}

export class GitHubAnchorProvider implements AnchorProvider {
  readonly provider = 'GITHUB' as const;
  private readonly branch: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: GitHubAnchorOptions) {
    this.branch = options.branch || 'main';
    this.fetchFn = options.fetchFn || fetch;
  }

  async anchor(payload: AnchorPayload): Promise<AnchorResult> {
    if (!this.options.token?.trim()) {
      throw new Error('GitHub anchoring requires ANCHOR_GITHUB_TOKEN to be configured.');
    }
    if (!this.options.owner?.trim() || !this.options.repo?.trim()) {
      throw new Error('GitHub anchoring requires ANCHOR_REPO_OWNER and ANCHOR_REPO_NAME.');
    }

    const anchoredAt = new Date();
    const datePrefix = payload.timestamp.slice(0, 10);
    const path = `anchors/${datePrefix}/${payload.merkleRoot.slice(0, 12)}.json`;
    const apiBase = `https://api.github.com/repos/${encodeURIComponent(
      this.options.owner
    )}/${encodeURIComponent(this.options.repo)}/contents/${path}`;

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${this.options.token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'waqf-chain-anchor/0.1',
    };

    let existingSha: string | undefined;
    const probe = await this.fetchFn(`${apiBase}?ref=${encodeURIComponent(this.branch)}`, {
      method: 'GET',
      headers,
    });
    if (probe.ok) {
      const existing = (await probe.json()) as { sha?: string };
      existingSha = existing.sha;
    }

    const serialized = JSON.stringify(
      { ...payload, anchoredAt: anchoredAt.toISOString() },
      null,
      2
    );

    const putRes = await this.fetchFn(apiBase, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `chore(anchor): ${payload.orgSlug} blocks #${payload.fromBlockIndex}-#${payload.toBlockIndex} (${payload.merkleRoot.slice(0, 12)})`,
        content: Buffer.from(serialized, 'utf8').toString('base64'),
        branch: this.branch,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });

    if (!putRes.ok) {
      const body = await putRes.text();
      throw new Error(`GitHub anchor API error (${putRes.status}): ${body}`);
    }

    const data = (await putRes.json()) as GitHubContentPutResponse;
    const commitSha = data.commit?.sha || `github:${payload.merkleRoot.slice(0, 12)}`;
    const externalUrl = data.content?.html_url || data.commit?.html_url;

    return {
      provider: this.provider,
      externalRef: commitSha,
      externalUrl,
      payload,
      anchoredAt,
    };
  }
}
