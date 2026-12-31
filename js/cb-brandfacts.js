/* Brand onboarding: the questions a new client answers, and the facts sheet made from their answers.
   The point: posts, strategies and brand guides use what the client told us. What they didn't answer is listed as
   "ask, don't guess", so nobody (a designer or Claude) fills the gap with something made up.
   Clients answer in calendar/welcome.html (questions, contact details and a drop zone that sorts files; the studio files it all away when it is open: sync).
   Used by desk/forms.html (the starter form and the checklist over the responses) and calendar/index.html (the strategy brief). */
(function () {
  "use strict";
  // [id, type, extra, English question, English help, Spanish question, Spanish help]. Ids start with bf_: that's how a form is known to be this one.
  const Q = [
    ["bf_h1", "heading", {}, "The basics", "Short answers are fine. If you’re not sure about something, leave it empty and we’ll ask you. We never fill it in for you.", "Lo básico", "Las respuestas cortas están bien. Si no sabes algo, déjalo vacío y te preguntamos. Nunca lo completamos por ti."],
    ["bf_name", "short", { required: true }, "Your brand’s name, written exactly how you want it", "Capitals, accents and symbols included.", "El nombre de tu marca, escrito exactamente como lo quieres", "Con mayúsculas, acentos y símbolos."],
    ["bf_what", "long", { max: 400 }, "What do you do, in one or two sentences?", "The way you’d tell a neighbor.", "¿Qué haces, en una o dos frases?", "Como se lo dirías a un vecino."],
    ["bf_offer", "long", {}, "What do you sell? List your main products or services", "One per line. Add prices only if we can show them.", "¿Qué vendes? Escribe tus productos o servicios principales", "Uno por línea. Pon precios solo si los podemos mostrar."],
    ["bf_where", "long", { max: 600 }, "Where can people buy from you?", "Address, areas you serve, website, delivery or shipping.", "¿Dónde te pueden comprar?", "Dirección, zonas donde trabajas, página web, entregas o envíos."],
    ["bf_h2", "heading", {}, "Your story", "Only what’s true and what you’re happy to share in public.", "Tu historia", "Solo lo que es cierto y te parece bien contar en público."],
    ["bf_start", "long", { max: 1500 }, "How and when did the business start?", "Who started it, the year, and why.", "¿Cómo y cuándo empezó el negocio?", "Quién lo empezó, el año y por qué."],
    ["bf_diff", "long", { max: 1000 }, "Why do customers choose you and not someone else?", "What they actually tell you, if you remember it.", "¿Por qué te eligen los clientes a ti y no a otro?", "Lo que te dicen de verdad, si lo recuerdas."],
    ["bf_proof", "long", { max: 1500 }, "What can we say about you that you can prove?", "Years open, awards, certifications, reviews, numbers. If it isn’t here, we won’t claim it.", "¿Qué podemos decir de ti que puedas demostrar?", "Años abiertos, premios, certificaciones, reseñas, números. Si no está aquí, no lo decimos."],
    ["bf_h3", "heading", {}, "Your customers and your voice", "", "Tus clientes y tu voz", ""],
    ["bf_who", "long", { max: 1000 }, "Who buys from you today, and who would you like to reach?", "", "¿Quién te compra hoy y a quién te gustaría llegar?", ""],
    ["bf_goal", "long", { max: 1000 }, "What do you want social media to do for you in the next three months?", "For example: more bookings, more orders on weekdays, people knowing you opened.", "¿Qué quieres que las redes logren para ti en los próximos tres meses?", "Por ejemplo: más reservas, más pedidos entre semana, que sepan que abriste."],
    ["bf_voice", "multi", { options: [["Warm", "Cálida"], ["Playful", "Divertida"], ["Elegant", "Elegante"], ["Direct", "Directa"], ["Expert", "Experta"], ["Bold", "Atrevida"], ["Calm", "Tranquila"], ["Traditional", "Tradicional"]] }, "How should your brand sound?", "Pick up to three.", "¿Cómo debe sonar tu marca?", "Elige hasta tres."],
    ["bf_words", "long", { max: 1000 }, "Words or phrases you always use", "A slogan, a greeting, what you call your products or your customers.", "Palabras o frases que siempre usas", "Un lema, un saludo, cómo llamas a tus productos o a tus clientes."],
    ["bf_never", "long", { max: 1500 }, "What should we never say or show?", "Words you don’t like, topics to avoid, old names, things people get wrong about you.", "¿Qué no debemos decir ni mostrar nunca?", "Palabras que no te gustan, temas a evitar, nombres viejos, cosas que la gente confunde sobre ti."],
    ["bf_h4", "heading", {}, "Before you send it", "", "Antes de enviarlo", ""],
    ["bf_check", "short", { max: 160 }, "Who should we ask when we’re not sure about a fact?", "A name is enough.", "¿A quién le preguntamos si dudamos de un dato?", "Con un nombre basta."],
    ["bf_ok", "consent", { required: true }, "Everything here is true, and you can use it in my posts, website and designs.", "", "Todo lo que escribí es cierto y lo pueden usar en mis publicaciones, mi página web y mis diseños.", ""],
  ];
  const fields = (es) => Q.map(([id, type, x, en, enH, sp, spH]) => {
    const f = { id, type, label: es ? sp : en, ...x }, help = es ? spH : enH; if (help) f.help = help;
    if (x.options) f.options = x.options.map((o) => o[es ? 1 : 0]); return f; });
  const words = (es) => es ? { open: true, title: "Cuéntanos sobre tu marca", intro: "Usamos tus respuestas para escribir y diseñar para ti. Lo que dejes vacío te lo preguntamos: no nos inventamos nada.", doneText: "Gracias. Si falta algo, te preguntamos antes de publicar nada." }
    : { open: true, title: "Tell us about your brand", intro: "We write and design from your answers. Anything you leave empty we’ll ask you about: we don’t make things up.", doneText: "Thank you. If something is missing, we’ll ask you before we post anything." };

  const isBrand = (form) => !!form && (form.fields || []).some((f) => String(f.id).startsWith("bf_"));
  const said = (a) => { if (!a) return ""; if (a.files) return a.files.filter((x) => !x.failed).map((x) => x.name).join(", "); if (a.a === true) return "Yes"; return (Array.isArray(a.a) ? a.a.join(", ") : String(a.a ?? "")).trim(); };
  /* The newest answer to each question wins, so a client can send the form again later to fill the gaps. */
  function facts(form, responses) {
    const newest = [...(responses || [])].sort((a, b) => new Date(b.at) - new Date(a.at)), known = [], missing = [];
    for (const f of form.fields || []) { if (f.type === "heading" || f.type === "consent") continue; let hit = null;
      for (const r of newest) { const v = said((r.answers || []).find((a) => a.id === f.id)); if (v) { hit = { id: f.id, q: f.label, a: v, at: r.at }; break; } }
      if (hit) known.push(hit); else missing.push({ id: f.id, q: f.label }); }
    return { known, missing, total: known.length + missing.length, at: newest[0] ? newest[0].at : null };
  }
  const day = (d) => { const t = new Date(d); return isNaN(t) ? "" : t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
  /* Markdown for a brief. h = heading level. */
  function sheet(form, responses, { h = 2 } = {}) {
    const F = facts(form, responses), H = "#".repeat(h);
    return `${H} Brand facts, in the client’s own words${F.at ? ` (last answered ${day(F.at)})` : ""}
Use only these facts about the business. Don’t add history, claims, numbers, awards, prices or reviews that aren’t here.

${F.known.map((k) => `- **${k.q}**\n${k.a.split(/\n+/).map((l) => "  > " + l.trim()).join("\n")}`).join("\n") || "_No answers yet._"}

${H} Not answered: ask, don’t guess
${F.missing.map((m) => `- ${m.q}`).join("\n") || "_Nothing missing._"}`;
  }
  const none = (h = 2) => `${"#".repeat(h)} Brand facts\n_This client hasn’t done their onboarding. Don’t invent facts about the business: ask first. (Clients, their page, Onboarding.)_`;

  /* ---------- sorting what clients drop in ---------- */
  // [key, English, Spanish, category in the brand's asset library ("" = stays in the client's files only: it may be private)]
  const GROUPS = [["logos", "Logos", "Logos", "Logos"], ["photos", "Photos", "Fotos", "Photos"], ["videos", "Videos", "Videos", "Videos"], ["menus", "Menus and price lists", "Menús y precios", "Menus and price lists"],
    ["brand", "Brand documents", "Documentos de marca", "Brand documents"], ["fonts", "Fonts", "Tipografías", "Fonts"], ["other", "Other documents", "Otros documentos", ""]];
  const TAG = "Brand setup: ";
  function sortFile(f) {
    const n = String((f && f.name) || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), t = String((f && f.type) || ""), ext = (n.match(/\.([a-z0-9]+)$/) || ["", ""])[1], w = (r) => new RegExp("(^|[^a-z])(" + r + ")([^a-z]|$)").test(n);
    if (/^(otf|ttf|woff2?)$/.test(ext)) return "fonts";
    if (/^video\//.test(t) || /^(mp4|mov|m4v|webm)$/.test(ext)) return "videos";
    if (w("contracts?|contratos?|agreements?|invoices?|facturas?|licen[cs]es?|licencias?|taxe?s?|impuestos?|receipts?|recibos?|statements?")) return "other"; // may be private, whatever else the name says
    if (/logo|isotipo|wordmark|monogram/.test(n)) return "logos";
    if (w("menus?|cartas?|prices?|pricing|precios?|tarifas?|catalogs?|catalogues?|catalogos?|brochures?|folletos?")) return "menus";
    const pic = /^image\//.test(t) || /^(png|jpe?g|webp|gif|heic|avif)$/.test(ext);
    if (w("brand|branding|marca|guidelines?|brandbook|style ?guide")) return "brand";
    if (/^(svg|ai|eps)$/.test(ext) || /svg/.test(t)) return "logos";
    return pic ? "photos" : "other";
  }
  const tag = (key) => TAG + (GROUPS.find((g) => g[0] === key) || GROUPS[GROUPS.length - 1])[1];
  const groupOf = (x) => { const t = String((x && x.text) || ""); if (!t.startsWith(TAG)) return ""; const g = GROUPS.find((y) => TAG + y[1] === t); return g ? g[0] : "other"; }; // "" = not from the onboarding page

  /* ---------- the client's onboarding form ---------- */
  // get(path) reads calendar/api/<path>; send(path, method, body) writes it
  const known = {};
  async function find(get, cid) {
    for (const f of ((await get("forms")).forms || []).filter((x) => x.clientId === cid)) { if (known[f.id] === false) continue;
      const d = await get("forms/" + encodeURIComponent(f.id)); if ((known[f.id] = isBrand(d))) return { ...d, id: f.id, open: !!f.open, n: f.n || 0, last: f.last || null }; }
    return null;
  }
  async function answers(get, id) { const all = []; let r, b = ""; do { r = await get("forms/" + encodeURIComponent(id) + "/responses?before=" + encodeURIComponent(b)); all.push(...r.responses); b = r.responses.length ? r.responses[r.responses.length - 1].id : ""; } while (r.more && b && all.length < 500); return all; }
  /* One per brand: starting it twice gives back the one that's there. */
  async function start(get, send, cid, brand, es) { const old = await find(get, cid); if (old) return old;
    const f = await send("forms", "POST", { name: "Brand onboarding" + (brand ? " · " + String(brand).slice(0, 60) : ""), clientId: cid, lang: es ? "es" : "en", fields: fields(es), ...words(es) }); known[f.id] = true;
    if (!(await find(get, cid)).open) { const { theme_, ...d } = await get("forms/" + encodeURIComponent(f.id)); await send("forms/" + encodeURIComponent(f.id), "PUT", { ...d, open: true, base: d.updated }); }
    return f; }

  /* ---------- the studio's side: put everything where it belongs ---------- */
  // Runs when the studio is open. Only fills what is empty, and handles each file once, so nothing Natalie changed or removed comes back.
  async function sync(get, send) {
    const list = ((await get("forms")).forms || []).filter((f) => f.clientId), { docs } = await get("docs?since=0&col=clients,cinfo,brand,inbox"), D = {}; for (const d of docs) if (d.data) D[d.path] = d.data;
    const files = {}; for (const [p, x] of Object.entries(D)) if (p.startsWith("inbox/") && x.kind === "file" && groupOf(x)) (files[x.clientId] = files[x.clientId] || []).push(x);
    const changed = [];
    for (const cid of new Set([...list.filter((f) => f.n).map((f) => f.clientId), ...Object.keys(files)])) { const c = D["clients/" + cid]; if (!c || c.erased) continue;
      const info = D["cinfo/" + cid] || {}, onb = info.onb || {}, done = new Set(onb.filed || []), fresh = (files[cid] || []).filter((x) => x.url && !done.has(x.url)), last = list.filter((f) => f.clientId === cid && f.n).map((f) => String(f.last || f.n)).sort().join("|");
      if (!fresh.length && last === (onb.last || "")) continue;
      const next = { ...info, onb: { ...onb, last, filed: [...done, ...fresh.map((x) => x.url)] } };
      if (last !== (onb.last || "")) { const form = await find(get, cid); if (form && form.n) { const all = await answers(get, form.id), F = facts(form, all), a = (id) => (F.known.find((k) => k.id === id) || {}).a || "";
        next.facts = sheet(form, all); const cl = { ...c }; if (!cl.goals && a("bf_goal")) cl.goals = a("bf_goal"); if (!cl.audience && a("bf_who")) cl.audience = a("bf_who");
        if (cl.goals !== c.goals || cl.audience !== c.audience) await send("docs/clients/" + cid, "PUT", cl); } }
      const add = fresh.map((x) => ({ x, cat: (GROUPS.find((g) => g[0] === groupOf(x)) || [])[3] })).filter((y) => y.cat);
      if (add.length) { const b = D["brand/" + cid] || {}, have = new Set((b.files || []).map((f) => f.url)), nf = add.filter((y) => !have.has(y.x.url)).map(({ x, cat }) => ({ name: String(x.name || "File").replace(/\.[a-z0-9]+$/i, (e) => /\.(ai|eps|psd|pdf|otf|ttf|woff2?|indd)$/i.test(e) ? e : ""), url: x.url, type: x.type || "", from: "client", cat }));
        const own = [...new Set(nf.map((f) => f.cat))].filter((k) => ["Menus and price lists", "Brand documents"].includes(k) && !(b.assetCats || []).includes(k));
        if (nf.length) await send("docs/brand/" + cid, "PUT", { ...b, files: [...(b.files || []), ...nf], ...(own.length ? { assetCats: [...(b.assetCats || []), ...own] } : {}) }); }
      await send("docs/cinfo/" + cid, "PUT", next); changed.push(cid); }
    return changed;
  }

  const api = { fields, words, isBrand, facts, sheet, none, GROUPS, sortFile, tag, groupOf, find, answers, start, sync };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.cbBrandFacts = api;
})();
