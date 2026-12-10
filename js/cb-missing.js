/* Files that don't load: instead of a broken picture, say why.
   /calendar/m/<key> answers 503 when the file lives only on the studio server and the server is offline,
   and 404 when the file is gone. Loaded by cb-i18n.js (client pages) and desk/bar.js (studio pages). */
(function () {
  if (window.__cbMissing) return; window.__cbMissing = true;
  const seen = new Map(); // url -> Promise<status>
  const status = (u) => { if (!seen.has(u)) seen.set(u, fetch(u, { method: 'HEAD', credentials: 'same-origin' }).then((r) => r.status).catch(() => 0)); return seen.get(u); };
  const card = (title, line) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="#f3f2f0"/><rect x="0.5" y="0.5" width="319" height="199" fill="none" stroke="#d8d6d2" stroke-dasharray="6 5"/>` +
    `<text x="160" y="96" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="15" font-weight="600" fill="#55524d">${title}</text>` +
    `<text x="160" y="120" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="12" fill="#8a867f">${line}</text></svg>`);
  const OFF = ['On the studio server', 'The server is offline. It shows again once it is back.'];
  const GONE = ['File not found', 'It may have been removed. Upload it again.'];
  const ERR = ['This file didn’t load', 'Refresh the page to try again.'];
  addEventListener('error', async (e) => {
    const el = e.target; if (!el || !el.tagName || el.dataset.cbMissing) return;
    const tag = el.tagName; if (tag !== 'IMG' && tag !== 'VIDEO' && tag !== 'SOURCE') return;
    const src = el.currentSrc || el.src || ''; if (!/\/calendar\/m\//.test(src)) return;
    const st = await status(src); if (st >= 200 && st < 300) return; // a decoding problem, not a missing file
    const [t, l] = st === 503 ? OFF : st === 404 ? GONE : ERR;
    const host = tag === 'SOURCE' ? el.parentElement : el; if (!host || host.dataset.cbMissing) return;
    host.dataset.cbMissing = String(st); host.title = t + '. ' + l;
    if (host.tagName === 'IMG') { host.srcset = ''; host.src = card(t, l); }
    else if (host.tagName === 'VIDEO') host.poster = card(t, l);
  }, true);
})();
