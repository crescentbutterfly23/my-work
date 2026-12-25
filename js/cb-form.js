/* Studio forms (made in desk/forms.html, kept by worker/forms.js).
   One file, two uses:
   1. In the Worker (and the checks) it hands over the rules: which questions show, and whether an answer is all right.
   2. On a web page it draws the form. Embed: <div data-cb-formid="ID"></div><script src=".../js/cb-form.js" defer></script>
   The rules are shared so the page and the server can never disagree about what's required. */
(function () {
  "use strict";
  const T = {
    en: { next: "Continue", back: "Back", send: "Send", sending: "Sending…", req: "required", opt: "optional", pick: "Choose…", step: "Question {a} of {b}", none: "This form isn’t available right now.", loading: "Loading the form…",
      done: "Thank you!", doneText: "We got your answers and will be in touch soon.", offline: "No connection. Check your internet and try again.", fail: "It didn’t send. Please try again.", fix: "Check the answers marked below.",
      need: "Please answer this one.", needPick: "Pick at least one.", needTick: "Please tick the box to continue.", needFile: "Please add a file.", email: "Check the email address.", phone: "Check the phone number.", long: "That’s too long (up to {n} characters).",
      bad: "Pick one of the answers.", date: "Check the date.", files: "Up to {n} files.", file: "Choose a file", files2: "Add another file", up: "Uploading {f}…", big: "{f} is too big. Up to {n} MB.", type: "{f} can’t be sent here. Use a photo, video, PDF, Office file, text file or zip.", rm: "Remove {f}", wait: "One moment, a file is still uploading.",
      fileOff: "{f} couldn’t be uploaded right now. You can still send the form and we’ll ask you for it.", left: "{n} left", of: "{a} of {b}" },
    es: { next: "Continuar", back: "Atrás", send: "Enviar", sending: "Enviando…", req: "obligatorio", opt: "opcional", pick: "Elige…", step: "Pregunta {a} de {b}", none: "Este formulario no está disponible ahora.", loading: "Cargando el formulario…",
      done: "¡Gracias!", doneText: "Recibimos tus respuestas y te escribiremos pronto.", offline: "Sin conexión. Revisa tu internet e inténtalo de nuevo.", fail: "No se envió. Inténtalo de nuevo.", fix: "Revisa las respuestas marcadas.",
      need: "Responde esta pregunta, por favor.", needPick: "Elige al menos una.", needTick: "Marca la casilla para continuar.", needFile: "Añade un archivo, por favor.", email: "Revisa el correo.", phone: "Revisa el teléfono.", long: "Es demasiado largo (hasta {n} caracteres).",
      bad: "Elige una de las respuestas.", date: "Revisa la fecha.", files: "Hasta {n} archivos.", file: "Elegir un archivo", files2: "Añadir otro archivo", up: "Subiendo {f}…", big: "{f} pesa demasiado. Hasta {n} MB.", type: "{f} no se puede enviar aquí. Usa una foto, video, PDF, archivo de Office, texto o zip.", rm: "Quitar {f}", wait: "Un momento, todavía se está subiendo un archivo.",
      fileOff: "{f} no se pudo subir ahora. Puedes enviar el formulario igualmente y te lo pediremos.", left: "quedan {n}", of: "{a} de {b}" } };
  const say = (lang, k, o) => String((T[lang === "es" ? "es" : "en"])[k] || k).replace(/\{(\w+)\}/g, (m, x) => (o && o[x] != null ? o[x] : m));

  /* ---------- the rules ---------- */
  const TYPES = ["short", "long", "email", "phone", "choice", "multi", "dropdown", "rating", "date", "file", "consent", "heading"];
  const FILE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", pdf: "application/pdf", mp4: "video/mp4", mov: "video/quicktime", txt: "text/plain", csv: "text/csv", zip: "application/zip",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
  const LIMIT = { short: 300, long: 5000, email: 160, phone: 40 }, maxOf = (f) => Math.min(+f.max > 0 ? +f.max : LIMIT[f.type] || 300, LIMIT[f.type] || 300);
  const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  /* an answer in its proper shape, whatever was sent */
  function norm(f, v) {
    if (f.type === "heading") return "";
    if (f.type === "multi") return [...new Set((Array.isArray(v) ? v : []).slice(0, 60).map(text).filter(Boolean))];
    if (f.type === "file") return (Array.isArray(v) ? v : []).slice(0, 20).filter((x) => x && typeof x === "object").map((x) => ({ key: text(x.key).slice(0, 60), name: text(x.name).slice(0, 160), ...(x.failed === true ? { failed: true } : {}) }));
    if (f.type === "consent") return v === true;
    if (f.type === "rating") { const n = +v; return v !== "" && v != null && Number.isInteger(n) ? n : ""; }
    return text(v);
  }
  const blank = (f, v) => f.type === "consent" ? v !== true : Array.isArray(v) ? !v.length : v === "" || v == null;
  /* "" when the answer is fine, otherwise what to tell the person */
  function check(f, v, lang) {
    const s = (k, o) => say(lang, k, o);
    if (f.type === "heading") return "";
    if (blank(f, v)) return f.required ? s(f.type === "multi" ? "needPick" : f.type === "consent" ? "needTick" : f.type === "file" ? "needFile" : "need") : "";
    if (LIMIT[f.type] && v.length > maxOf(f)) return s("long", { n: maxOf(f) });
    if (f.type === "email" && !/^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/.test(v)) return s("email");
    if (f.type === "phone" && (!/^[+()\d\s.\-/x#ext]+$/i.test(v) || v.replace(/\D/g, "").length < 6)) return s("phone");
    if (f.type === "choice" || f.type === "dropdown") return (f.options || []).includes(v) ? "" : s("bad");
    if (f.type === "multi") return v.every((x) => (f.options || []).includes(x)) ? "" : s("bad");
    if (f.type === "rating") return v >= 1 && v <= (f.scale || 5) ? "" : s("bad");
    if (f.type === "date") { const d = new Date(v + "T12:00:00Z"); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(d) && d.toISOString().slice(0, 10) === v ? "" : s("date"); }
    if (f.type === "file") return v.length > (f.files || 1) ? s("files", { n: f.files || 1 }) : "";
    return "";
  }
  function match(j, f, v) {
    if (j.op === "filled") return !blank(f, v); if (j.op === "empty") return blank(f, v);
    if (blank(f, v)) return false; // no answer yet: nothing to act on
    const has = Array.isArray(v) ? v.includes(j.v) : String(v) === String(j.v);
    return j.op === "is" ? has : j.op === "not" ? !has : j.op === "min" ? +v >= +j.v : j.op === "max" ? +v <= +j.v : false;
  }
  /* which questions a person sees, given their answers. Jumps only go forward, so this always ends. */
  function visible(fields, answers) {
    const out = [], at = {}; fields.forEach((f, i) => { at[f.id] = i; });
    for (let i = 0; i < fields.length;) { const f = fields[i]; out.push(f.id); let to = i + 1;
      for (const j of f.jumps || []) if (match(j, f, answers[f.id])) { const t = j.to === "end" ? fields.length : at[j.to]; if (t > i) { to = t; break; } }
      i = to; }
    return out;
  }
  /* the screens of the one-at-a-time look: a question marked "join" stays with the one before it */
  function screens(fields) { const g = []; for (const f of fields) { if (f.join && g.length) g[g.length - 1].push(f.id); else g.push([f.id]); } return g; }

  const rules = { T, say, TYPES, FILE_TYPES, LIMIT, maxOf, norm, blank, check, match, visible, screens };
  if (typeof module === "object" && module && module.exports) { module.exports = rules; return; }
  if (typeof document === "undefined" || window.cbForm) return;

  /* ---------- the page side ---------- */
  const ORIGIN = (() => { try { return new URL(document.currentScript.src).origin; } catch (e) { return location.origin; } })();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CSS = `:host{display:block;--bg:var(--cbf-bg,#fff);--ink:var(--cbf-ink,#161616);--btn:var(--cbf-btn,#161616);--btnInk:var(--cbf-btn-ink,#fff);--field:var(--cbf-field,color-mix(in srgb,var(--bg) 88%,#fff));--line:var(--cbf-line,color-mix(in srgb,var(--ink) 52%,var(--bg)));--r:var(--cbf-radius,12px);--err:var(--cbf-err,color-mix(in srgb,#c4161c 70%,var(--ink)));color:var(--ink);font-size:17px;font-weight:400;line-height:1.5;font-family:var(--cbf-body,inherit);text-align:left}
*{box-sizing:border-box}[hidden]{display:none!important}form{margin:0}
.q{border:0;margin:0 0 28px;padding:0;min-width:0}.st .g .q:last-child{margin-bottom:0}
.l{display:block;padding:0;margin:0 0 6px;font-size:18px;font-weight:var(--cbf-label-weight,600);line-height:1.35;font-family:var(--cbf-head,inherit);color:inherit}.st .g>.q:first-child .l{font-size:var(--cbf-step-size,clamp(24px,4.5vw,34px));line-height:var(--cbf-step-line,1.15);margin-bottom:8px;font-weight:var(--cbf-step-weight,600);text-transform:var(--cbf-step-case,none);letter-spacing:var(--cbf-step-tracking,normal)}
.l small{font-size:14px;font-weight:400;font-family:var(--cbf-body,inherit);opacity:.75;margin-left:4px}.h{margin:0 0 12px;opacity:.82;font-size:16px}.st .g>.q:first-child .h{margin-bottom:22px}.st .g>.q:first-child .l:not(:has(+.h)){margin-bottom:20px}a{color:inherit}
input:not([type=radio],[type=checkbox],[type=file]),textarea,select{width:100%;font:inherit;font-size:17px;color:inherit;background:var(--field);border:1.5px solid var(--line);border-radius:var(--r);padding:13px 15px;min-height:50px;margin:0}
textarea{min-height:140px;resize:vertical;display:block}::placeholder{color:inherit;opacity:.6}option{color:#161616;background:#fff}
:focus-visible,input:focus,textarea:focus,select:focus{outline:3px solid var(--btn);outline-offset:2px}
.o{display:flex;flex-direction:column;gap:9px}.pills .o{flex-direction:row;flex-wrap:wrap}
.o label{position:relative;display:flex;align-items:center;gap:11px;min-height:50px;padding:11px 16px;border:1.5px solid var(--line);border-radius:var(--cbf-choice-radius,var(--r));background:var(--field);cursor:pointer}
.o input{width:19px;height:19px;margin:0;flex:none;accent-color:var(--btn)}.o label:has(input:checked){background:var(--btn);color:var(--btnInk);border-color:var(--btn)}.o label:has(input:checked) input{accent-color:var(--btnInk)}
.o label:has(:focus-visible){outline:3px solid var(--btn);outline-offset:3px}.o input:focus{outline:0}
.pics .o{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--cbf-pic,158px),1fr));gap:14px}.pics .o label{flex-direction:column;align-items:stretch;gap:0;padding:0;overflow:hidden;border-width:3px;font-weight:700;font-size:15.5px;line-height:1.2;transition:transform .15s,box-shadow .15s}.pics .o img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-bottom:3px solid var(--line)}.pics .o span{padding:11px 12px;margin:auto 0;min-height:42px;display:flex;align-items:center}.pics .o label.np{justify-content:center}.pics .o label.np span{font:700 27px/1 Caveat,cursive;justify-content:center;text-align:center;min-height:0}
@media(hover:hover){.pics .o label:hover{transform:translate(-2px,-2px);box-shadow:5px 5px 0 var(--line)}}
.pics .o input{position:absolute;opacity:0;width:1px;height:1px}
.pills .o input{position:absolute;opacity:0;width:1px;height:1px}
.rate .o{flex-direction:row;flex-wrap:wrap}.rate .o label{justify-content:center;min-width:50px;padding:0 12px;font-weight:600}.rate .o input{position:absolute;opacity:0;width:1px;height:1px}
.ends{display:flex;justify-content:space-between;gap:12px;font-size:14px;opacity:.8;margin-top:6px}
.tick{display:flex;gap:12px;align-items:flex-start;cursor:pointer}.tick input{width:22px;height:22px;margin:1px 0 0;flex:none;accent-color:var(--btn)}
.cnt{display:block;text-align:right;font-size:13px;opacity:.75;margin-top:4px}
@media (prefers-reduced-motion:no-preference){.bad .e:not(:empty){animation:shk .4s cubic-bezier(.16,1,.3,1)}@keyframes shk{20%{transform:translateX(-7px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(2px)}}}
.e{margin:8px 0 0;color:var(--err);font-weight:600;font-size:15px}.e:empty,.m:empty{display:none}.bad input:not([type=radio],[type=checkbox]),.bad textarea,.bad select,.bad .o label{border-color:var(--err)}
.f{display:grid;gap:8px;justify-items:start}.f ul{list-style:none;margin:0;padding:0;display:grid;gap:6px;width:100%}.f li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 8px 8px 14px;border:1.5px solid var(--line);border-radius:var(--r);overflow-wrap:anywhere}
.f input{position:absolute;opacity:0;width:1px;height:1px}.f label:has(:focus-visible){outline:3px solid var(--btn);outline-offset:3px}
.b{font-size:17px;font-weight:600;line-height:1.1;font-family:inherit;min-height:52px;padding:0 28px;border-radius:var(--cbf-btn-radius,999px);border:1.5px solid var(--btn);background:var(--btn);color:var(--btnInk);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.b:disabled{opacity:.6;cursor:default}.b.s{min-height:46px;padding:0 20px;font-size:16px;background:transparent;color:inherit;border-color:var(--line)}.b.t{background:none;border-color:transparent;color:inherit;padding:0 14px}.x{font-size:14px;font-weight:600;line-height:1;font-family:inherit;min-height:36px;padding:0 12px;border:0;border-radius:var(--r);background:none;color:inherit;text-decoration:underline;cursor:pointer}
.n{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:30px}.m{margin:16px 0 0;font-weight:600;color:var(--err)}
.p{display:flex;gap:7px;margin:0 0 34px}.p i{flex:1;height:4px;border-radius:2px;background:var(--cbf-bar,color-mix(in srgb,var(--ink) 20%,transparent))}.p i.on{background:var(--cbf-bar-on,var(--btn))}
.sr,.hp{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.g.in{animation:cbf .28s cubic-bezier(.22,1,.36,1)}@keyframes cbf{from{opacity:0;transform:translateY(10px)}}
.d{text-align:center;padding:24px 0}.d h2{font-size:clamp(28px,5vw,40px);font-weight:600;line-height:1.15;font-family:var(--cbf-head,inherit);margin:0 0 12px;outline:0}.d p{margin:0 auto;max-width:46ch;white-space:pre-line}
@media(prefers-reduced-motion:reduce){.g.in{animation:none}}`;
  let nid = 0;
  const el = (tag, o, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(o || {})) { if (v == null || v === false) continue; if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (k in n && typeof v !== "string") n[k] = v; else n.setAttribute(k, v === true ? "" : v); } n.append(...kids.filter((x) => x != null)); return n; };
  /* plain text with [words](address) turned into links; nothing else is read as code */
  function rich(s) { const out = [], re = /\[([^\]\n]{1,120})\]\(([^)\s]{1,400})\)/g; let i = 0, m; s = String(s || "");
    while ((m = re.exec(s))) { out.push(s.slice(i, m.index)); let u = null; try { u = new URL(m[2], ORIGIN + "/"); } catch (e) {} out.push(u && /^(https?|mailto|tel):$/.test(u.protocol) ? el("a", { href: u.href, target: "_blank", rel: "noopener", text: m[1] }) : m[1]); i = re.lastIndex; }
    out.push(s.slice(i)); return out.filter(Boolean); }

  function mount(host, def, opt) {
    opt = opt || {}; const L = (k, o) => say(def.lang, k, o), F = def.fields || [], A = {}, N = {}, t0 = Date.now(), steps = def.look === "steps", own = opt.own || host.dataset.style === "page", json = (k) => { try { return JSON.parse(host.dataset[k] || "{}"); } catch (e) { return {}; } }, pics = json("cbPics"), pre = json("cbPrefill"); // a page can add a photo to an answer, and tick answers ahead of time
    if (!own && def.theme) { const t = def.theme; for (const [k, v] of [["bg", t.bg], ["ink", t.ink], ["btn", t.btn], ["btn-ink", t.btnInk], ["head", t.head && `"${t.head}",system-ui,sans-serif`], ["body", t.body && `"${t.body}",system-ui,sans-serif`]]) if (v) host.style.setProperty("--cbf-" + k, v);
      if (t.fontsUrl && ![...document.querySelectorAll("link[rel=stylesheet]")].some((x) => x.href === t.fontsUrl)) document.head.append(el("link", { rel: "stylesheet", href: t.fontsUrl })); }
    const root = host.shadowRoot || host.attachShadow({ mode: "open" }); root.textContent = ""; host.lang = def.lang === "es" ? "es" : "en";
    root.append(el("style", { text: CSS }));
    const form = el("form", { novalidate: true, class: steps ? "st" : "pg", "aria-label": def.title || null }), trap = el("input", { name: "_gotcha", tabindex: "-1", autocomplete: "off" }), msg = el("p", { class: "m", role: "alert" });
    const prog = steps ? el("div", { class: "p", "aria-hidden": "true" }) : null, live = el("p", { class: "sr", role: "status" }); let ptr = 0, busy = 0, cur = 0, hist = [];
    const setErr = (id, t) => { const n = N[id]; if (!n) return; n.err.textContent = t || ""; n.box.classList.toggle("bad", !!t); for (const c of n.ctl) { if (t) { c.setAttribute("aria-invalid", "true"); c.setAttribute("aria-describedby", [n.help, n.err.id].filter(Boolean).join(" ")); } else { c.removeAttribute("aria-invalid"); if (n.help) c.setAttribute("aria-describedby", n.help); else c.removeAttribute("aria-describedby"); } } };
    const set = (f, v) => { A[f.id] = v; if (N[f.id].err.textContent) setErr(f.id, check(f, norm(f, v), def.lang)); refresh(); };

    function draw(f) {
      const id = "cbf" + ++nid, n = { ctl: [], err: el("p", { class: "e", id: id + "e", "aria-live": "polite" }) }; N[f.id] = n;
      const mark = f.type === "heading" || f.required || steps ? null : el("small", { text: "(" + L("opt") + ")" });
      const help = f.help ? el("p", { class: "h", id: id + "h" }, ...rich(f.help)) : null; if (help) n.help = id + "h";
      const inp = (o) => { const x = el(f.type === "long" ? "textarea" : "input", { id, name: f.id, required: !!f.required, maxLength: LIMIT[f.type] ? maxOf(f) : null, placeholder: f.placeholder || null, "aria-describedby": n.help || null, ...o }); x.addEventListener("input", () => set(f, x.value)); n.ctl.push(x); return x; };
      if (f.type === "heading") { n.box = el("div", { class: "q" }, el("h2", { class: "l", text: f.label }), help); return n.box; }
      if (f.type === "consent") { const c = el("input", { type: "checkbox", id, name: f.id, required: !!f.required, "aria-describedby": n.help || null }); c.addEventListener("change", () => set(f, c.checked)); n.ctl.push(c); n.box = el("div", { class: "q" }, el("label", { class: "tick", for: id }, c, el("span", {}, ...rich(f.label))), help, n.err); return n.box; }
      if (["choice", "multi", "rating"].includes(f.type)) {
        const multi = f.type === "multi", rate = f.type === "rating", list = rate ? Array.from({ length: f.scale || 5 }, (_, i) => String(i + 1)) : f.options || [], o = el("div", { class: "o" });
        list.forEach((x) => { const c = el("input", { type: multi ? "checkbox" : "radio", name: id, value: x, "aria-describedby": n.help || null }); n.ctl.push(c); const pic = !rate && Object.keys(pics).length && list.some((y) => pics[y]), lab = el("label", { class: pic && !pics[x] ? "np" : null }, c, pic && pics[x] ? el("img", { src: pics[x], alt: "" }) : null, el("span", { text: x })); if (pic) o.dataset.pics = "1";
          if (Array.isArray(pre[f.id]) && pre[f.id].includes(x)) { c.checked = true; A[f.id] = multi ? [...(A[f.id] || []), x] : x; }
          lab.addEventListener("pointerdown", () => { ptr = Date.now(); });
          c.addEventListener("change", () => { set(f, multi ? n.ctl.filter((y) => y.checked).map((y) => y.value) : c.value); if (!multi && steps && Date.now() - ptr < 1200 && group().length === 1) setTimeout(() => next(), reduce ? 0 : 180); }); // a tap moves on; arrow keys don't
          o.append(lab); });
        n.box = el("fieldset", { class: "q " + (rate ? "rate" : o.dataset.pics ? "pics" : f.pills ? "pills" : "") }, el("legend", { class: "l", text: f.label }, mark), help, o, rate && (f.low || f.high) ? el("div", { class: "ends" }, el("span", { text: f.low || "" }), el("span", { text: f.high || "" })) : null, n.err); return n.box; }
      if (f.type === "file") return drawFile(f, n, id, help, mark);
      let c, more = null;
      if (f.type === "dropdown") { c = el("select", { id, name: f.id, required: !!f.required, "aria-describedby": n.help || null }, el("option", { value: "", text: L("pick") }), ...(f.options || []).map((x) => el("option", { value: x, text: x }))); c.addEventListener("change", () => set(f, c.value)); n.ctl.push(c); }
      else if (f.type === "long") { c = inp({ rows: "5" }); if (f.max) { more = el("small", { class: "cnt" }); const paint = () => { more.textContent = L("left", { n: maxOf(f) - c.value.length }); }; c.addEventListener("input", paint); paint(); } }
      else { const nm = /name|nombre/i.test(f.id + " " + f.label); c = inp({ type: { email: "email", phone: "tel", date: "date" }[f.type] || "text", autocomplete: { email: "email", phone: "tel" }[f.type] || (nm && f.type === "short" ? "name" : null) }); if (f.type === "email" || f.type === "phone") c.addEventListener("blur", () => { if (c.value.trim()) setErr(f.id, check(f, norm(f, c.value), def.lang)); }); }
      n.box = el("div", { class: "q" }, el("label", { class: "l", for: id, text: f.label }, mark), help, c, more, n.err); return n.box;
    }
    function drawFile(f, n, id, help, mark) {
      const ul = el("ul"), c = el("input", { type: "file", id, accept: Object.keys(FILE_TYPES).map((x) => "." + x).join(","), multiple: (f.files || 1) > 1, "aria-labelledby": id + "l " + id + "b", "aria-describedby": n.help || null }), t = el("span", { id: id + "b", text: L("file") }), lab = el("label", { class: "b s", for: id }, c, t), list = []; n.ctl.push(c);
      const paint = () => { ul.textContent = ""; list.forEach((x) => { const r = el("button", { type: "button", class: "x", text: L("rm", { f: "" }).trim(), "aria-label": L("rm", { f: x.name }) }); r.onclick = () => { list.splice(list.indexOf(x), 1); save(); c.focus(); }; ul.append(el("li", {}, el("span", { text: x.up ? L("up", { f: x.name }) : x.name }), r)); }); lab.hidden = list.length >= (f.files || 1); t.textContent = L(list.length ? "files2" : "file"); };
      const save = () => { paint(); set(f, list.filter((x) => !x.up).map((x) => ({ key: x.key || "", name: x.name, ...(x.failed ? { failed: true } : {}) }))); };
      c.addEventListener("change", async () => { const all = [...c.files]; c.value = "";
        for (const file of all) { if (list.length >= (f.files || 1)) { setErr(f.id, L("files", { n: f.files || 1 })); break; }
          const ext = (file.name.match(/\.([a-z0-9]+)$/i) || ["", ""])[1].toLowerCase(), mb = f.mb || 10; if (!FILE_TYPES[ext]) { setErr(f.id, L("type", { f: file.name })); continue; } if (file.size > mb * 1048576) { setErr(f.id, L("big", { f: file.name, n: mb })); continue; }
          setErr(f.id, ""); const x = { name: file.name, up: true }; list.push(x); paint(); if (opt.preview) { x.up = false; x.failed = true; save(); continue; }
          busy++; live.textContent = L("up", { f: file.name });
          try { const r = await fetch(`${ORIGIN}/f/${def.id}/file?q=${encodeURIComponent(f.id)}&name=${encodeURIComponent(file.name)}`, { method: "POST", body: file }), j = await r.json().catch(() => ({})); x.up = false;
            if (r.ok) x.key = j.key; else if (j.offline) { x.failed = true; save(); setErr(f.id, L("fileOff", { f: file.name })); continue; } else { list.splice(list.indexOf(x), 1); save(); setErr(f.id, j.error || L("fail")); continue; } save(); }
          catch (e) { list.splice(list.indexOf(x), 1); save(); setErr(f.id, L("offline")); } finally { busy--; live.textContent = ""; } } });
      n.box = el("div", { class: "q" }, el("span", { class: "l", id: id + "l", text: f.label }, mark), help, el("div", { class: "f" }, ul, lab), n.err); return n.box;
    }

    const G = steps ? screens(F) : [F.map((f) => f.id)], by = Object.fromEntries(F.map((f) => [f.id, f])), boxes = G.map((g) => el("div", { class: "g" }, ...g.map((id) => draw(by[id]))));
    const back = el("button", { type: "button", class: "b t", text: L("back") }), go = el("button", { type: "submit", class: "b" });
    let vis = new Set(); const group = () => G[cur].filter((id) => vis.has(id)), open = () => G.map((g, i) => i).filter((i) => G[i].some((id) => vis.has(id)));
    const nextOf = () => open().find((i) => i > cur);
    function refresh() { const clean = {}; for (const f of F) clean[f.id] = norm(f, A[f.id]); vis = new Set(visible(F, clean)); for (const f of F) N[f.id].box.hidden = !vis.has(f.id);
      if (!steps) { go.textContent = def.button || L("send"); return; } const o = open(), at = o.indexOf(cur); prog.textContent = ""; o.forEach((_, i) => prog.append(el("i", { class: i <= at ? "on" : null }))); back.hidden = !hist.length; go.textContent = nextOf() == null ? def.button || L("send") : L("next"); }
    function show(i, focus) { cur = i; boxes.forEach((b, k) => { b.hidden = steps && k !== i; b.classList.remove("in"); }); refresh(); msg.textContent = ""; if (!focus) return; if (!reduce) boxes[i].classList.add("in");
      const o = open(); live.textContent = L("step", { a: o.indexOf(i) + 1, b: o.length }); const id = group().find((x) => N[x].ctl.length); if (id) { const c = N[id].ctl; (c.find((x) => x.checked) || c[0]).focus({ preventScroll: true }); } if (host.getBoundingClientRect().top < 0) host.scrollIntoView({ block: "start" }); }
    const bad = (ids) => { let first = null; for (const id of ids) { const e = check(by[id], norm(by[id], A[id]), def.lang); setErr(id, e); if (e && !first) first = id; } if (first) N[first].ctl[0].focus(); return first; };
    function next() { if (busy) { msg.textContent = L("wait"); return; } if (bad(group())) return; const n = nextOf(); if (n == null) return send(); hist.push(cur); show(n, true); }
    back.onclick = () => { if (hist.length) show(hist.pop(), true); };
    form.addEventListener("submit", (e) => { e.preventDefault(); if (steps) return next(); if (busy) { msg.textContent = L("wait"); return; } if (bad(group())) { msg.textContent = L("fix"); return; } send(); });
    async function send() {
      if (go.disabled) return; msg.textContent = ""; if (opt.preview) return finish({});
      go.disabled = back.disabled = true; go.textContent = L("sending"); const answers = {}; for (const id of vis) if (by[id].type !== "heading") answers[id] = norm(by[id], A[id]);
      try { const r = await fetch(`${ORIGIN}/f/${def.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers, page: location.origin + location.pathname, ms: Date.now() - t0, _gotcha: trap.value }) }), j = await r.json().catch(() => ({}));
        if (!r.ok) { const ids = Object.keys(j.fields || {}).filter((id) => N[id]); if (ids.length) { if (steps) { const i = G.findIndex((g) => g.includes(ids[0])); if (i !== cur) show(i, true); } ids.forEach((id) => setErr(id, j.fields[id])); if (N[ids[0]].ctl[0]) N[ids[0]].ctl[0].focus(); } throw new Error(j.error || L("fail")); }
        finish(j); }
      catch (e) { msg.textContent = e instanceof TypeError ? L("offline") : e.message; host.dispatchEvent(new CustomEvent("cbform:error", { bubbles: true, composed: true, detail: { message: msg.textContent } })); }
      finally { go.disabled = back.disabled = false; refresh(); }
    }
    function finish() {
      const nf = F.find((f) => f.id === "name") || F.find((f) => f.type === "short" && /name|nombre/i.test(f.label)), who = nf ? norm(nf, A[nf.id]).split(/\s+/)[0] : "", fill = (s) => String(s).replace(/\s*\{name\}/g, (m) => who ? m.replace("{name}", who) : "");
      const detail = { title: fill(def.doneTitle || L("done")), text: fill(def.doneText || L("doneText")), name: who };
      if (!host.dispatchEvent(new CustomEvent("cbform:sent", { bubbles: true, composed: true, cancelable: true, detail }))) return;
      const h = el("h2", { tabindex: "-1", text: detail.title }); form.replaceWith(el("div", { class: "d" }, h, el("p", {}, ...rich(detail.text)))); h.focus(); if (def.doneUrl && !opt.preview) setTimeout(() => { location.href = def.doneUrl; }, 1400);
    }
    form.append(...[prog, ...boxes, el("div", { class: "hp", "aria-hidden": "true" }, trap), msg, el("div", { class: "n" }, go, steps ? back : null), live].filter(Boolean));
    root.append(form); refresh(); show(steps ? open()[0] || 0 : 0, false);
    return { answers: A, reset: () => mount(host, def, opt) };
  }

  async function load(host) {
    if (host.__cbf) return; host.__cbf = 1; const id = host.dataset.cbFormid; if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(id || "")) return;
    const alt = host.querySelector("[data-cb-form-fallback]");
    try { const r = await fetch(ORIGIN + "/f/" + id + ".json"), j = await r.json(); if (!r.ok) throw new Error(j.error); mount(host, j); }
    catch (e) { if (alt) { [...host.children].forEach((x) => { x.hidden = x !== alt; }); alt.hidden = false; } else { host.textContent = ""; host.append(el("p", { role: "status", text: e instanceof TypeError || !e.message ? T.en.none : e.message })); } host.dispatchEvent(new CustomEvent("cbform:unavailable", { bubbles: true })); }
  }
  const all = (scope) => (scope || document).querySelectorAll("[data-cb-formid]").forEach(load);
  window.cbForm = { mount, load: all, rules, origin: ORIGIN };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => all()); else all();
})();
