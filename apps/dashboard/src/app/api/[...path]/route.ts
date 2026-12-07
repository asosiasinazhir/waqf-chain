import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function getUpstreamBaseUrl(): string {
  return (
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:3001'
  ).replace(/\/+$/, '');
}

async function proxyRequest(
  req: NextRequest,
  context: { params: { path: string[] } }
): Promise<NextResponse> {
  const pathSegments = context.params.path || [];
  const targetUrl = `${getUpstreamBaseUrl()}/api/${pathSegments.join('/')}${req.nextUrl.search}`;

  const headers = new Headers();
  for (const name of ['accept', 'content-type', 'authorization', 'x-api-key']) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: 'no-store',
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await req.arrayBuffer();
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const outHeaders = new Headers();
    for (const name of ['content-type', 'content-disposition', 'cache-control']) {
      const val = upstream.headers.get(name);
      if (val) outHeaders.set(name, val);
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Upstream API unreachable',
      },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
