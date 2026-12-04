/* Shoot list: turns a content plan's videos (script + storyboard) into an editable multi-page design
   in the template builder (a carousel group of 1080x1350 pages), so Natalie can tweak it and send it
   to the client's Messages. cbMakeShootList({ api, cid, client, brand, plan, posts }) → first page id. */
(() => {
  const W = 1080, H = 1350, M = 0.06;
  let n = 0; const uid = () => "s" + Date.now().toString(36) + (n++).toString(36);
  const fmtD = (s) => { if (!s) return ""; const d = new Date(String(s).length <= 10 ? s + "T12:00" : s); return isNaN(d) ? s : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
  const tm = (s) => { const m = /T(\d\d):(\d\d)/.exec(s || ""); if (!m) return ""; let h = +m[1]; const ap = h >= 12 ? "pm" : "am"; h = h % 12 || 12; return h + ":" + m[2] + ap; };
  const txt = (o) => ({ id: uid(), type: "text", fixed: true, resize: "fixed", align: "left", valign: "top", font: "body", size: 30, weight: 400, ...o, label: o.label || String(o.text || "Text").slice(0, 24), ph: o.text, sample: o.text, max: Math.max(40, String(o.text || "").length) });
  const rect = (o) => ({ id: uid(), type: "shape", shape: "rect", stroke: "none", sw: 0, r: 0, pin: true, label: "Box", ...o });

  function pagesFor(p, c) {
    const pl = p.plan || {}, sb = pl.storyboard || [], out = [];
    const head = (title, sub) => [
      txt({ label: "Title", text: title, x: M, y: .05, w: 1 - 2 * M, h: .07, font: "head", size: 64, weight: 800, color: c.ink }),
      txt({ label: "Details", text: sub, x: M, y: .125, w: 1 - 2 * M, h: .035, size: 26, color: c.accent, weight: 700 }),
      rect({ label: "Rule", x: M, y: .17, w: 1 - 2 * M, h: .003, fill: c.ink })];
    const sub = [fmtD(p.date) + (tm(p.date) ? " · " + tm(p.date) : ""), pl.prepBy ? "Ready by " + fmtD(pl.prepBy) : "", (p.platforms || []).join(", "), pl.format || ""].filter(Boolean).join("  ·  ");
    const secs = sb.reduce((a, f) => a + (+f.secs || 0), 0);
    // page 1: script (and the shot notes from the brief)
    const B = head(p.title || "Video", sub);
    let y = .2;
    if (pl.brief) { B.push(txt({ label: "Direction", text: pl.brief, x: M, y, w: 1 - 2 * M, h: .09, size: 26, color: c.soft })); y += .1; }
    B.push(txt({ label: "Script heading", text: "Script" + (secs ? " · about " + secs + "s" : ""), x: M, y, w: .6, h: .035, font: "head", size: 34, weight: 800, color: c.ink })); y += .045;
    B.push(rect({ label: "Script panel", x: M, y, w: 1 - 2 * M, h: .93 - y, fill: c.panel, r: 18 }));
    B.push(txt({ label: "Script", text: pl.script || "Script coming soon.", x: M + .03, y: y + .02, w: 1 - 2 * M - .06, h: .93 - y - .04, size: 30, lh: 1.35, color: c.ink }));
    out.push({ name: (p.title || "Video") + " · script", boxes: B });
    // storyboard pages: 6 frames each (3 x 2), each frame a 9:16 card with its shot and on-screen text, notes below
    for (let k = 0; k < sb.length; k += 6) {
      const S = head((p.title || "Video") + " · storyboard", sub + (sb.length > 6 ? `  ·  ${k / 6 + 1}/${Math.ceil(sb.length / 6)}` : "")), cols = 3, gx = .03, fw = (1 - 2 * M - gx * (cols - 1)) / cols, fh = fw * (16 / 9) * (W / H) * .62, rowH = .385;
      sb.slice(k, k + 6).forEach((f, j) => { const cx = M + (j % cols) * (fw + gx), cy = .2 + Math.floor(j / cols) * rowH, num = k + j + 1;
        S.push(rect({ label: "Frame " + num, x: cx, y: cy, w: fw, h: fh, fill: c.panel, stroke: c.ink, sw: 3, r: 14 }));
        if (window.cbSketchURL && f.img) S.push({ id: uid(), type: "image", label: "Frame " + num + " photo", url: f.img, x: cx + .006, y: cy + .006, w: fw - .012, h: (fh - .012) * .64, fit: "cover", fixed: true }); // the real photo sits under the sketch's top part
        if (window.cbSketchURL) S.push({ id: uid(), type: "image", label: "Frame " + num + " sketch", url: cbSketchURL(f, { ink: c.ink, accent: c.accent }), x: cx + .006, y: cy + .006, w: fw - .012, h: fh - .012, fit: "cover", fixed: true });
        S.push(txt({ label: "Frame " + num + " number", text: num + (f.shot ? "  " + String(f.shot).toUpperCase() : ""), x: cx + .015, y: cy + .008, w: fw - .03, h: .03, size: 20, weight: 800, color: c.ink }));
        if (f.text && !window.cbSketchURL) S.push(txt({ label: "Frame " + num + " on-screen text", text: f.text, x: cx + .02, y: cy + fh * .35, w: fw - .04, h: fh * .4, font: "head", size: 30, weight: 800, align: "center", valign: "middle", color: c.ink }));
        if (f.secs) S.push(txt({ label: "Frame " + num + " seconds", text: f.secs + "s", x: cx + fw - .08, y: cy + fh - .035, w: .065, h: .028, size: 20, align: "right", color: c.soft }));
        const note = [f.show, f.say ? "“" + f.say + "”" : ""].filter(Boolean).join("\n");
        if (note) S.push(txt({ label: "Frame " + num + " notes", text: note, x: cx, y: cy + fh + .008, w: fw, h: rowH - fh - .02, size: 20, lh: 1.3, color: c.ink }));
      });
      out.push({ name: (p.title || "Video") + " · storyboard", boxes: S });
    }
    return out;
  }

  async function cbMakeShootList({ api, cid, client, brand, plan, posts }) {
    const cs = (brand && brand.colors) || [], hex = (x) => (x && (x.hex || x)) || null;
    const c = { paper: "#F3EBE3", ink: hex(cs[1]) || "#14110F", accent: hex(cs[0]) || "#BA132F", panel: "#FFFFFF", soft: "#5b524d" };
    const vids = posts.filter((p) => p.plan && (p.plan.record || (p.plan.storyboard || []).length || p.plan.script)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (!vids.length) throw new Error("This plan has no videos to film.");
    const name = (client && client.name) || "Client", period = plan.period || "";
    // cover: what to film, when it's due, grouped by the date it must be ready
    const lines = vids.map((p, i) => `${i + 1}. ${p.title || "Video"} — posts ${fmtD(p.date)}${p.plan.prepBy ? ", ready by " + fmtD(p.plan.prepBy) : ""}`).join("\n");
    const cover = [
      txt({ label: "Title", text: "Shoot list", x: M, y: .07, w: 1 - 2 * M, h: .1, font: "head", size: 110, weight: 800, color: c.ink }),
      txt({ label: "Client and dates", text: name + (period ? " · " + period : ""), x: M, y: .18, w: 1 - 2 * M, h: .04, size: 34, weight: 700, color: c.accent }),
      rect({ label: "Rule", x: M, y: .235, w: 1 - 2 * M, h: .003, fill: c.ink }),
      txt({ label: "Intro", text: `${vids.length} video${vids.length > 1 ? "s" : ""} to record. Each one has its script and a storyboard on the next pages. Film them in one or two sessions and send the clips in Messages by the ready-by date.`, x: M, y: .26, w: 1 - 2 * M, h: .09, size: 30, lh: 1.35, color: c.ink }),
      rect({ label: "List panel", x: M, y: .37, w: 1 - 2 * M, h: .54, fill: c.panel, r: 18 }),
      txt({ label: "Video list", text: lines, x: M + .03, y: .39, w: 1 - 2 * M - .06, h: .5, size: 30, lh: 1.45, color: c.ink }),
      txt({ label: "Credit", text: "Crescent Butterfly", x: M, y: .94, w: 1 - 2 * M, h: .03, size: 22, align: "right", color: c.soft })];
    const pages = [{ name: "Cover", boxes: cover }, ...vids.flatMap((p) => pagesFor(p, c))];
    const group = "sl" + Date.now().toString(36), title = "Shoot list — " + name + (period ? " (" + period + ")" : ""), ids = [];
    for (let i = 0; i < pages.length; i++) {
      const id = "tm" + Date.now().toString(36) + i.toString(36); ids.push(id);
      const t = { id, name: title + " · " + (i + 1), desc: pages[i].name, w: W, h: H, fill: c.paper, photoLayer: "under", on: false, clientId: cid, by: "designer", kind: "doc", boxes: pages[i].boxes,
        carousel: { group, name: title, slide: i + 1 }, target: { col: "shoot", id: plan.id, name: title, group } };
      await api("docs/tmpl/" + id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(t) });
    }
    return ids[0];
  }
  window.cbMakeShootList = cbMakeShootList;
})();
