import type { NextRequest } from 'next/server';

/** Browser file elements cannot add bearer headers; forward only the selected session cookie. */
export async function proxyPrivateFile(request: NextRequest, id: string, portal: boolean) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' });
  const cookie = request.cookies.get(portal ? 'krek_portal_session' : 'krek_session')?.value;
  let token: string;
  try { token = cookie ? decodeURIComponent(cookie) : ''; } catch { token = ''; }
  if (!/^[A-Za-z0-9_.|=-]{16,4096}$/.test(token)) return new Response(null, { status: 401, headers });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404, headers });
  try {
    const target = new URL(process.env.API_PROXY_TARGET ?? process.env.QUALITY_API_PROXY_TARGET ?? 'http://127.0.0.1:8000');
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) return new Response(null, { status: 502, headers });
    target.pathname = target.pathname.replace(/\/$/, '') + `/api/v1/${portal ? 'portal/' : ''}file-downloads/${encodeURIComponent(id)}`;
    target.search = request.nextUrl.search;
    const upstream = await fetch(target, {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30_000),
    });
    for (const name of ['content-type', 'content-disposition', 'content-security-policy', 'x-request-id', 'content-range', 'accept-ranges']) {
      const value = upstream.headers.get(name); if (value) headers.set(name, value);
    }
    return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers });
  } catch {
    // Never log the signed URL, session cookie, headers or upstream exception.
    return new Response(null, { status: 502, headers });
  }
}
