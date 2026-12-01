/* Make a post without leaving the template tool.
   "Make a post" opens a sheet over the editor: caption, title, schedule (suggested from the client's
   strategy), platforms, pillar and format. Save as draft → the post lands in the content calendar as a
   Draft (only the studio sees it). Send for review → status "For review", so the client sees it.
   Uses the globals of desk/templates.html: T, tmpls, cid, clients, brand(), logoImg, api(), esc(). */
(function () {
  const PN = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn", pinterest: "Pinterest", threads: "Threads", x: "X" };
  const CAP = { instagram: 2200, facebook: 63206, tiktok: 2200, linkedin: 3000, pinterest: 500, threads: 500, x: 280 };
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const DAYS_ES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const e = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

  /* ---------- the agreed posting schedule, from the client's newest strategy ---------- */
  // A strategy doc may carry schedule: [{ day: "tue" | 2, time: "10:00" }, …]. Older ones only have the
  // deck's HTML, so we read lines like "Tuesday · 10:00 AM" / "martes 7 pm" out of its text.
  function dayIdx(v) { if (typeof v === "number") return v % 7; const s = String(v || "").toLowerCase().slice(0, 3);
    let i = DAYS.findIndex((d) => d.startsWith(s)); if (i < 0) i = DAYS_ES.findIndex((d) => d.normalize("NFD").replace(/\p{M}/gu, "").startsWith(s.normalize("NFD").replace(/\p{M}/gu, ""))); return i; }
  function hm(t) { const m = /(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/i.exec(String(t || "")); if (!m) return null;
    let h = +m[1]; const mi = +(m[2] || 0), ap = (m[3] || "").toLowerCase().replace(/[^ap]/g, "");
    if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0; return h < 24 && mi < 60 ? [h, mi] : null; }
  function fromText(html) {
    const txt = String(html || "").replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
    const names = [...DAYS, ...DAYS_ES, "mon", "tue", "wed", "thu", "fri", "sat", "sun", "lun", "mar", "mié", "mie", "jue", "vie", "sáb", "sab", "dom"].join("|");
    const re = new RegExp(`\\b(${names})\\w*\\b[^\\d]{0,25}(\\d{1,2}(?:[:.h]\\d{2})?\\s*(?:a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)?)`, "gi"), out = [];
    let m; while ((m = re.exec(txt))) { const d = dayIdx(m[1]), t = hm(m[2]); if (d >= 0 && t && (m[2].includes(":") || /[ap]/i.test(m[2]) || /h/.test(m[2]))) out.push({ day: d, h: t[0], m: t[1] }); }
    return out; }
  async function schedule() {
    try { const d = await api("docs?since=0"), mine = (d.docs || []).filter((x) => x.data && x.path.startsWith("strategy/") && (x.path === "strategy/" + cid || x.path.startsWith("strategy/" + cid + "--") || x.data.clientId === cid))
        .sort((a, b) => String(b.data.date || b.data.at || "").localeCompare(String(a.data.date || a.data.at || "")));
      const posts = (d.docs || []).filter((x) => x.path.startsWith("posts/") && x.data && x.data.clientId === cid).map((x) => x.data);
      for (const s of mine) { const v = s.data;
        const slots = Array.isArray(v.schedule) ? v.schedule.map((x) => { const t = hm(x.time); return t && { day: dayIdx(x.day), h: t[0], m: t[1] }; }).filter((x) => x && x.day >= 0) : fromText(v.html);
        if (slots.length) return { slots, posts, name: v.name || "strategy" }; }
      return { slots: [], posts, name: "" };
    } catch (x) { return { slots: [], posts: [], name: "" }; } }
  // the next agreed slot at least an hour away whose day doesn't already have a post for this client
  function nextSlot(S) { if (!S.slots.length) return null; const taken = new Set(S.posts.filter((p) => p.date && p.status !== "Idea").map((p) => String(p.date).slice(0, 10)));
    const soon = Date.now() + 36e5;
    for (let k = 0; k < 35; k++) { const day = new Date(); day.setDate(day.getDate() + k);
      for (const s of S.slots.filter((x) => x.day === day.getDay()).sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m))) {
        const t = new Date(day); t.setHours(s.h, s.m, 0, 0); if (t.getTime() < soon) continue;
        if (!taken.has(local(t).slice(0, 10))) return t; } }
    return null; }

  /* ---------- the design as it looks in the editor, slide by slide ---------- */
  function slides() { if (!(T.carousel && T.carousel.group)) return [T];
    return Object.values(tmpls).filter((t) => t.carousel && t.carousel.group === T.carousel.group).map((t) => (t.id === T.id ? T : t)).sort((a, b) => (a.carousel.slide || 0) - (b.carousel.slide || 0)); }
  // fill every field with what the editor shows (the sample text / sample photo)
  function filled(t) { const F = {}, P = {}; (t.boxes || []).forEach((b) => { if (b.type === "text" && !b.fixed) F[b.id] = b.sample || b.ph || ""; if (b.sampleImg) P[b.id] = b.sampleImg; }); return { F, P }; }
  function draw(t) { const c = document.createElement("canvas"), { F, P } = filled(t); cbRenderCustom(c, t, brand(), F, P, logoImg); return { c, F }; }

  /* ---------- the sheet ---------- */
  const css = `.qp-bg{position:fixed;inset:0;background:rgba(20,16,15,.45);z-index:9000;display:grid;place-items:center;padding:16px}
  .qp{background:#fff;color:#14100f;border-radius:18px;width:min(760px,100%);max-height:calc(100dvh - 32px);overflow:auto;display:grid;grid-template-columns:200px 1fr;align-items:start;gap:20px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.3);font:15px/1.4 system-ui,-apple-system,sans-serif}
  .qp h2{margin:0 0 4px;font-size:20px;text-transform:none;letter-spacing:0}.qp label.l,.qp h2{font-family:system-ui,-apple-system,sans-serif}.qp .nt{color:#6b625c;font-size:13px;margin:2px 0 0}
  .qp .pvs{display:grid;gap:8px;align-content:start;position:sticky;top:0;max-height:calc(100dvh - 72px);overflow:auto}.qp .pvs canvas{width:100%;height:auto;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.15)}
  .qp label.l{display:flex;justify-content:space-between;align-items:baseline;font-weight:600;font-size:13px;margin:12px 0 4px}.qp label.l small{font-weight:400;color:#6b625c}
  .qp input[type=text],.qp input[type=datetime-local],.qp select,.qp textarea{width:100%;min-height:44px;margin:0;text-align:left;-webkit-appearance:none;appearance:none;box-sizing:border-box;border:1px solid #d9d1ca;border-radius:10px;padding:10px;font:inherit;background:#fff;color:inherit}
  .qp select{background:#fff url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27%3E%3Cpath d=%27M1 1l5 5 5-5%27 fill=%27none%27 stroke=%27%236b625c%27 stroke-width=%271.5%27/%3E%3C/svg%3E") no-repeat right 12px center;padding-right:32px}.qp textarea{min-height:120px;resize:vertical}.qp .row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .qp .sug{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:6px;font-size:13px;color:#6b625c}.qp .sug button{flex:none;border:1px solid #d9d1ca;background:#faf6f2;border-radius:999px;padding:4px 10px;font:inherit;cursor:pointer}
  .qp .plats{display:flex;flex-wrap:wrap;gap:6px}.qp .plats label{display:flex;margin:0;font-weight:500;gap:6px;align-items:center;border:1px solid #d9d1ca;border-radius:999px;padding:6px 10px;font-size:13px;cursor:pointer}
  .qp .plats input{margin:0}.qp .over{color:#b3261e}
  .qp .acts{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px}.qp .acts button{border:1px solid #d9d1ca;background:#fff;border-radius:999px;padding:10px 16px;font:inherit;font-weight:600;cursor:pointer}
  .qp .acts .hot{background:#c8102e;border-color:#c8102e;color:#fff}.qp .acts button:disabled{opacity:.5}
  .qp .msg{min-height:1.2em;font-size:13px;margin:8px 0 0}.qp .msg.err{color:#b3261e}
  @media (max-width:640px){.qp{grid-template-columns:1fr}.qp .pvs{grid-template-columns:repeat(auto-fill,minmax(90px,1fr))}}`;

  window.cbQuickPost = async function () {
    if (typeof T === "undefined" || !T || !cid) return;
    if (!document.getElementById("qp-css")) { const s = document.createElement("style"); s.id = "qp-css"; s.textContent = css; document.head.append(s); }
    const S = slides(), cl = (typeof clients !== "undefined" && clients[cid]) || {}, pillars = cl.pillars && cl.pillars.length ? cl.pillars : ["Product", "Lifestyle", "Education", "Behind the scenes"];
    const conn = Object.entries(cl.handles || {}).filter(([k, v]) => PN[k] && v && String(v).trim()).map(([k]) => k), on = conn.length ? conn : ["instagram"];
    const name = (T.carousel && T.carousel.group ? T.carousel.name : T.name) || "Post";
    const bg = document.createElement("div"); bg.className = "qp-bg";
    bg.innerHTML = `<div class="qp" role="dialog" aria-modal="true" aria-labelledby="qp-h">
      <div class="pvs" id="qp-pv"></div>
      <div><h2 id="qp-h">Make a post</h2><p class="nt">Adds this design to ${e(cl.name || cl.client || "the client")}’s content calendar. You stay here.</p>
        <label class="l" for="qp-t">Name</label><input type="text" id="qp-t" maxlength="80" value="${e(name)}">
        <label class="l" for="qp-c">Description <small id="qp-cn">0</small></label><textarea id="qp-c" maxlength="2200" placeholder="The caption people will read under the post."></textarea>
        <label class="l" for="qp-w">Schedule</label><input type="datetime-local" id="qp-w"><div class="sug" id="qp-s">Looking up the agreed schedule…</div>
        <label class="l">Platforms</label><div class="plats">${Object.keys(PN).map((k) => `<label><input type="checkbox" value="${k}"${on.includes(k) ? " checked" : ""}>${PN[k]}</label>`).join("")}</div>
        <div class="row"><div><label class="l" for="qp-p">Content pillar</label><select id="qp-p"><option value="">None</option>${pillars.map((p) => `<option>${e(p)}</option>`).join("")}</select></div>
          <div><label class="l" for="qp-f">Format</label><select id="qp-f"><option value="post">Feed post${S.length > 1 ? " (carousel)" : ""}</option><option value="story">Story</option></select></div></div>
        <p class="msg" id="qp-m" role="status"></p>
        <div class="acts"><button type="button" data-x>Cancel</button><button type="button" id="qp-d">Save as draft</button><button type="button" class="hot" id="qp-r">Send for review</button></div>
      </div></div>`;
    document.body.append(bg);
    const $ = (s) => bg.querySelector(s), msg = (t, bad) => { $("#qp-m").textContent = t; $("#qp-m").className = "msg" + (bad ? " err" : ""); };
    const close = () => { bg.remove(); removeEventListener("keydown", esc_); }, esc_ = (ev) => { if (ev.key === "Escape") close(); };
    addEventListener("keydown", esc_); $("[data-x]").onclick = close; bg.onclick = (ev) => { if (ev.target === bg) close(); };
    // previews
    const made = S.map((t) => { const d = draw(t); $("#qp-pv").append(d.c); return d; });
    // caption count against the tightest checked platform
    const plats = () => [...bg.querySelectorAll(".plats input:checked")].map((i) => i.value);
    const count = () => { const n = $("#qp-c").value.length, lim = Math.min(...plats().map((k) => CAP[k] || 2200), 2200), k = plats().find((p) => CAP[p] === lim);
      $("#qp-cn").textContent = n + " / " + lim + (k && lim < 2200 ? " (" + PN[k] + ")" : ""); $("#qp-cn").className = n > lim ? "over" : ""; };
    $("#qp-c").oninput = count; bg.querySelectorAll(".plats input").forEach((i) => (i.onchange = count)); count(); $("#qp-c").focus();
    // suggested time from the strategy
    schedule().then((sc) => { const t = nextSlot(sc), s = $("#qp-s"); if (!s) return;
      if (t) { $("#qp-w").value = local(t); s.innerHTML = `<span>Suggested: <b>${e(t.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</b> · from ${e(sc.name)}</span><button type="button">Use</button>`;
        s.querySelector("button").onclick = () => ($("#qp-w").value = local(t)); }
      else s.textContent = sc.slots.length ? "Every agreed slot in the next few weeks already has a post." : "No posting schedule in this client’s strategy yet."; });

    async function save(status) {
      const rev = status === "For review", when = $("#qp-w").value, pl = plats(), cap = $("#qp-c").value.trim();
      if (rev && !cap) { msg("Add a description before sending it for review.", 1); return; }
      if (rev && !pl.length) { msg("Pick at least one platform.", 1); return; }
      if (rev && !when) { msg("Pick a time before sending it for review.", 1); return; }
      bg.querySelectorAll(".acts button").forEach((b) => (b.disabled = true)); msg("Saving…");
      try { const slug = ($("#qp-t").value || "post").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "post", media = [], fields = {};
        for (let i = 0; i < made.length; i++) { const blob = await new Promise((r) => made[i].c.toBlob(r, "image/jpeg", 0.92));
          const u = await api("upload?kind=made&client=" + encodeURIComponent(cid) + "&name=" + encodeURIComponent(slug + (made.length > 1 ? "-" + (i + 1) : "") + ".jpg"), { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
          media.push({ id: u.id, url: u.url, kind: "image", type: "image/jpeg" });
          Object.entries(made[i].F).forEach(([k, v]) => (fields[made.length > 1 ? i + ":" + k : k] = v)); }
        const id = "cp" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const post = { id, clientId: cid, by: "designer", title: $("#qp-t").value.trim() || name, caption: cap, date: when || "", dueAt: new Date(when || Date.now()).toISOString(),
          platforms: pl, status, fmt: $("#qp-f").value, pillar: $("#qp-p").value, media, feedback: [], published: {},
          template: { id: T.carousel && T.carousel.group ? "c-" + T.carousel.group : "x-" + T.id, fields, style: "", photos: {} } };
        await api("docs/posts/" + id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(post) });
        close(); toast(rev ? "Sent for review ✓ The client can see it now." : "Saved as a draft ✓ Only you see it in the calendar.", "../calendar/?client=" + encodeURIComponent(cid) + "");
      } catch (x) { msg("Couldn’t save: " + x.message, 1); bg.querySelectorAll(".acts button").forEach((b) => (b.disabled = false)); } }
    $("#qp-d").onclick = () => save("Draft"); $("#qp-r").onclick = () => save("For review");
  };

  function toast(text, href) { const t = document.createElement("div");
    t.style.cssText = "position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:#14100f;color:#fff;border-radius:999px;padding:10px 16px;z-index:9001;font:14px system-ui,sans-serif;display:flex;gap:12px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.3)";
    t.innerHTML = `<span>${e(text)}</span><a href="${e(href)}" target="_blank" rel="noopener" style="color:#ffb4c0;font-weight:600">View in calendar</a>`; document.body.append(t); setTimeout(() => t.remove(), 6000); }
})();
