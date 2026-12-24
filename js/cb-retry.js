/* Reading the studio's documents can be refused for a moment when the server is busy (503). Ask again, twice at most, before a page gives up.
   Only plain reads of api/docs: a save is never sent twice. */
(function () {
  const go = window.fetch.bind(window), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  window.fetch = async (input, init) => {
    const u = typeof input === "string" ? input : "", read = /(^|\/)api\/docs\?/.test(u) && (!init || !init.method || /^get$/i.test(init.method));
    let r = await go(input, init);
    for (let i = 0; read && i < 2 && (r.status === 503 || r.status === 429); i++) { await wait(400 * (i + 1)); r = await go(input, init); }
    return r;
  };
})();
