/* The site's front door. shopdoor.js answers the print shop's two addresses, index.js everything else, and missing.js swaps a blank "not found" for the designed page. */
import app from './index.js';
import { missing } from './missing.js';
import { shopDoor } from './shopdoor.js';
export * from './index.js';
/* The sign-in page and the signed-in pages: no other website may show them inside itself, and browsers never guess a file's type. Forms, link pages and the Workshop keep their own rules. */
export function safe(req, res) { if (res.status === 101 || !/^\/(signin|signout|calendar|desk|admin|project-edit|circle)(\/|\.html|$)/.test(new URL(req.url).pathname)) return res;
  const h = new Headers(res.headers), add = (k, v) => { if (!h.has(k)) h.set(k, v); }; add('content-security-policy', "frame-ancestors 'self'"); add('x-content-type-options', 'nosniff'); add('referrer-policy', 'strict-origin-when-cross-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }); }
export default { ...app, fetch: async (req, env, ctx) => safe(req, await missing(req, (await shopDoor(req, env, ctx, app)) || (await app.fetch(req, env, ctx)), env)) };
