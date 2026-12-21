export const runtime = 'nodejs';

// Proxy for GET /materials/section (the section view a web-source citation
// chip opens). Forwards `?doc_id=` and the caller's Authorization header; the
// backend checks course membership and returns the section's stored text.
export async function GET(req: Request) {
  const rawBackend = process.env.AI_TA_API_BASE_URL;
  const backend = rawBackend ? rawBackend.replace(/\/+$/, '') : '';
  if (!backend) {
    return new Response('AI_TA_API_BASE_URL missing', { status: 500 });
  }

  const search = new URL(req.url).search;
  const authHeader = req.headers.get('authorization');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (authHeader) headers.Authorization = authHeader;

  let resp: Response;
  try {
    resp = await fetch(`${backend}/materials/section${search}`, {
      headers,
      cache: 'no-store',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown backend connection error';
    return new Response(`Failed to reach backend /materials/section: ${msg}`, { status: 502 });
  }

  return new Response(resp.body, {
    status: resp.status,
    headers: {
      'Content-Type': resp.headers.get('content-type') ?? 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}
