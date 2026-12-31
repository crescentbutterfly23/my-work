// Instagram collab invites: a post's `collab` names the accounts invited to share it when it goes out.
// Instagram takes up to 3 usernames on feed pictures, carousels and Reels, not on stories. Each account still accepts the invite in the app.
export function collabNames(p) {
  if (!p || p.fmt === 'story' || p.trial) return []; // a trial Reel is only a test with non-followers, so nobody is invited to it
  const list = Array.isArray(p.collab) ? p.collab : String(p.collab || '').split(/[\s,]+/);
  const names = list.map((x) => String(x || '').trim().replace(/^@/, '').toLowerCase()).filter((x) => /^[a-z0-9._]{1,30}$/.test(x));
  return [...new Set(names)].slice(0, 3);
}
// Makes the Instagram container with the invites. If Instagram refuses it, tries once without them, so an invite never stops a post.
export async function withCollab(p, make) {
  const names = collabNames(p); delete p.collabErr;
  if (!names.length) return make({});
  try { return await make({ collaborators: names }); }
  catch (e) { const c = await make({}); p.collabErr = String(e.message || e).slice(0, 200); return c; }
}
