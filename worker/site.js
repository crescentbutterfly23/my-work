/* The site's front door: index.js answers everything, and missing.js swaps a blank "not found" for the designed page. */
import app from './index.js';
import { missing } from './missing.js';
export * from './index.js';
export default { ...app, fetch: async (req, env, ctx) => missing(req, await app.fetch(req, env, ctx), env) };
