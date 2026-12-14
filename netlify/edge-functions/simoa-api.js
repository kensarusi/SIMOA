export default async function proxyApi(request) {
  const configuredOrigin = Netlify.env.get('SIMOA_API_ORIGIN');
  const proxyKey = Netlify.env.get('SIMOA_PROXY_KEY');
  let origin;

  try {
    origin = new URL(configuredOrigin);
    if (!proxyKey || origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
      throw new Error('Expected an HTTPS origin');
    }
  } catch {
    return Response.json({ detail: 'API de SIMOA sin configurar' }, { status: 503 });
  }

  const incoming = new URL(request.url);
  const upstream = new URL(origin);
  upstream.pathname = incoming.pathname;
  upstream.search = incoming.search;

  const headers = new Headers(request.headers);
  // Keep Netlify's own access and visitor cookies out of the SIMOA API request.
  const cookies = (headers.get('cookie') || '').split(';').map((cookie) => cookie.trim())
    .filter((cookie) => /^(simoa_access_token|simoa_csrf)=/.test(cookie));
  headers.delete('cookie');
  if (cookies.length) headers.set('cookie', cookies.join('; '));
  headers.delete('host');
  headers.set('accept-encoding', 'identity');
  headers.set('x-simoa-proxy-key', proxyKey);

  try {
    const response = await fetch(upstream, {
      method: request.method,
      headers,
      body: request.body,
      duplex: 'half',
      redirect: 'manual',
      signal: request.signal,
    });
    const responseHeaders = new Headers(response.headers);
    responseHeaders.set('cache-control', 'no-store');
    const location = responseHeaders.get('location');
    if (location) {
      const target = new URL(location, origin);
      if (target.origin === origin.origin) {
        responseHeaders.set('location', target.pathname + target.search + target.hash);
      }
    }
    // The response body stays a stream so EventSource can receive updates immediately.
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return Response.json({ detail: 'API de SIMOA temporalmente no disponible' }, { status: 502 });
  }
}
