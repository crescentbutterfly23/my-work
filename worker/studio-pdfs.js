// PDFs too big for Cloudflare's static files (over 25 MB). They are kept on the TerraMaster (studio-store, /media/<key>)
// and only open for the studio, after sign-in.
const G = '/assets/projects/Velum/04_Guidelines/';
export const STUDIO_PDFS = new Map(['AnaLopez_Brand_Guidelines_EN.pdf', 'AnaLopez_Manual_de_Marca_ES.pdf'].map((f) => [G + f, f]));

// me = who is signed in (or null); fetchStore(path, init) reads from studio-store
export async function studioPdf(req, url, me, fetchStore) {
  const text = (t, status) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  const key = STUDIO_PDFS.get(url.pathname); if (!key) return text('Not found', 404);
  if (req.method !== 'GET' && req.method !== 'HEAD') return text('Not allowed', 405);
  if (!me) return Response.redirect(url.origin + '/signin?to=' + encodeURIComponent(url.pathname), 302);
  if (!me.designer) return text('This file is only for the studio.', 403);
  const r = await fetchStore('/media/' + key, { method: req.method }).catch(() => null);
  if (!r || !r.ok) return text('This file is on the studio server, which can’t be reached right now. Try again soon.', 503);
  const h = new Headers({ 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${key}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
  const len = r.headers.get('content-length'); if (len) h.set('content-length', len);
  return new Response(req.method === 'HEAD' ? null : r.body, { status: 200, headers: h });
}
