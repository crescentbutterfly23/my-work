/* The site's front door. shopdoor.js answers the print shop's two addresses, index.js everything else, and missing.js swaps a blank "not found" for the designed page. */
import app from './index.js';
import { missing } from './missing.js';
import { shopDoor } from './shopdoor.js';
export * from './index.js';
export default { ...app, fetch: async (req, env, ctx) => missing(req, (await shopDoor(req, env, ctx, app)) || (await app.fetch(req, env, ctx)), env) };
