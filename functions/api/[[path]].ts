import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from '../../shared/pagesProxy';

interface ProxyBindings {
  API_ORIGIN?: string;
  API_PROXY_SECRET?: string;
}

function unavailable(status: 502 | 503) {
  return Response.json({ error: 'The API is temporarily unavailable.' }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function onRequest({ request, env }: { request: Request; env: ProxyBindings }) {
  const incoming = new URL(request.url);
  const upstream = URL.parse(env.API_ORIGIN ?? '');
  const secret = env.API_PROXY_SECRET;
  if (
    !upstream || upstream.protocol !== 'https:' || upstream.origin === incoming.origin ||
    upstream.username || upstream.password || upstream.pathname !== '/' || upstream.search || upstream.hash ||
    !secret || secret.length < 32
  ) {
    return unavailable(503);
  }

  // Keep the configured host fixed even if the request path starts with multiple slashes.
  upstream.pathname = incoming.pathname;
  upstream.search = incoming.search;

  const headers = new Headers();
  for (const name of ['accept', 'content-type', 'content-encoding', 'cookie', 'origin']) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const clientIp = request.headers.get('CF-Connecting-IP');
  if (clientIp) headers.set(PROXY_CLIENT_IP_HEADER, clientIp);

  try {
    headers.set(PROXY_SECRET_HEADER, secret);
    const response = await fetch(upstream, {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
      cache: 'no-store',
    });

    // API calls have no redirects. Keep cookies and the proxy secret on the configured origin.
    if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
      return unavailable(502);
    }

    const result = new Response(response.body, response);
    result.headers.set('Cache-Control', 'no-store');
    return result;
  } catch {
    return unavailable(502);
  }
}
