/* The site's front door. Everything goes to index.js exactly as before. When a person opens an address that leads nowhere and the answer would be a blank page, they get 404.html instead.
   Files, pictures and API calls keep their own plain answers. */
export async function missing(req, res, env) {
  if (res.status !== 404 || req.method !== 'GET' || !/text\/html/.test(req.headers.get('accept') || '')) return res;
  const type = res.headers.get('content-type') || ''; if (type && !/^text\/plain/.test(type)) return res;
  if (/\/api\//.test(new URL(req.url).pathname)) return res;
  const page = await env.ASSETS.fetch(new Request(new URL('/404', req.url))).catch(() => null); if (!page || !page.ok) return res;
  return new Response(page.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
