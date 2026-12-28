/* The job tracker on a ticket: a bar whose steps light up as the work moves along. The studio sets the step (desk/messages.html, or the
   Workshop's print board); the client sees the bar on their ticket, and Cres answers from it. No AI writes a status.
   Kept on the ticket itself:  mtopics/<client>-<ticket>.job = { step, at: { <step>: when }, file, ship }     file is the Workshop's print job
   Quotes are here too: see further down. */
(function (root) {
  const pic = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  /* id, place on the bar, English, Spanish, what Cres says in each */
  const STEPS = [
    ["received", 0, "Received", "Recibido", "we have it, and it’s waiting for its turn", "ya lo tenemos y espera su turno", "M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5"],
    ["working", 1, "Designing", "Diseñando", "we’re working on the design", "estamos trabajando en el diseño", "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"],
    ["printing", 2, "Printing", "Imprimiendo", "it’s being printed", "se está imprimiendo", "M7 8V3h10v5M7 17H4V8h16v9h-3M7 13h10v8H7z"],
    ["check", 3, "Quality check", "Control de calidad", "it’s printed, and we’re checking and finishing it", "ya está impreso y lo estamos revisando y terminando", "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20M8 10.5l2 2 3-3.5"],
    ["ready", 4, "Ready", "Listo", "it’s ready for you", "ya está listo para ti", "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"],
    ["shipping", 4, "Shipping", "En camino", "it’s on its way to you", "ya va en camino", "M3 6h11v10H3zM14 9h4l3 4v3h-7M7 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
    ["delivered", 4, "Delivered", "Entregado", "it was delivered", "ya se entregó", "M4 12.5l5 5L20 6.5"],
  ];
  const of = (id) => STEPS.find((s) => s[0] === id), esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  /* The bar ends in Ready when the client picks it up and in Shipping when it's sent. The studio says which:  .job.ship */
  const last = (job) => (job && (job.ship || job.step === "shipping") ? "shipping" : "ready");
  const shipIt = (job, ship) => (job.step === "ready" || job.step === "shipping" ? set(job, ship ? "shipping" : "ready") : { ...job, ship: !!ship });
  const isOn = (job) => !!(job && of(job.step));
  /* Moves the job. Times of later steps are dropped when it goes back, so the bar never shows a step that is no longer true. */
  function set(job, step, now = new Date().toISOString(), more) {
    const s = of(step); if (!s) return null; const was = (job && job.at) || {}, k = STEPS.indexOf(s), at = {};
    for (const x of STEPS.slice(0, k)) if (was[x[0]]) at[x[0]] = was[x[0]]; at[step] = job && job.step === step && was[step] ? was[step] : now;
    const ship = step === "shipping" || (step !== "ready" && !!(job && job.ship));
    return { ...(job || {}), ...(more || {}), step, at, ship };
  }
  /* The print board only ever moves it forward; going back is the studio's own choice. */
  const forward = (job, step, now, more) => { const a = STEPS.indexOf(of(step)), b = isOn(job) ? STEPS.indexOf(of(job.step)) : -1; return a > b ? set(job, step, now, more) : { ...(job || {}), ...(more || {}) }; };
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString(document.documentElement.lang || undefined, { month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString(document.documentElement.lang || undefined, { hour: "numeric", minute: "2-digit" }); };
  const CSS = `.jt{list-style:none;margin:0;padding:12px 14px;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0;font:600 13px/1.25 Inter,system-ui,sans-serif}
.jt li{min-width:0;display:grid;align-content:start;justify-items:center;gap:6px;text-align:center;color:inherit}.jt .bar{position:relative;display:grid;place-items:center;width:100%;height:42px;margin-right:-9px;background:light-dark(#e7e0d6,#3a3534);color:light-dark(#574f49,#cfc6bd);clip-path:polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%,12px 50%)}
.jt li:first-child .bar{clip-path:polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%)}.jt li:last-child .bar{clip-path:polygon(0 0,100% 0,100% 100%,0 100%,12px 50%)}
.jt .past .bar{background:#ba132f;color:#fff}.jt .now .bar{background:#ba132f;color:#fff}.jt .now .bar::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.45) 50%,transparent 70%);background-size:250% 100%;animation:jt 2.2s linear infinite}
.jt .now:last-child .bar::after{display:none}.jt .next{font-weight:500;opacity:.75}.jt .now b{font-weight:800}.jt b{font-weight:inherit;overflow-wrap:anywhere}.jt small{display:block;font-weight:400;font-size:11.5px;opacity:.8}
.jt button{all:unset;cursor:pointer;display:grid;justify-items:center;gap:6px;width:100%}.jt button:hover .bar{filter:brightness(.94)}.jt button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.jq{margin:12px 14px;padding:10px 14px;border:2px solid currentColor;font:14px/1.4 Inter,system-ui,sans-serif}.jqh{display:flex;justify-content:space-between;gap:12px;font-size:16px}.jq ul{list-style:none;margin:6px 0;padding:0}.jq li{display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-top:1px solid light-dark(#e2dacf,#3a3534)}.jq li span:first-child{min-width:0;overflow-wrap:anywhere}.jq li small{display:block;font-size:12.5px;opacity:.75}.jq li b{white-space:nowrap;font-variant-numeric:tabular-nums}.jqc{font-size:13px;margin:0 0 8px}.jqc summary{cursor:pointer;padding:6px 0;font-weight:600}.jqi{font-size:14px;margin:0 0 4px}.jqa{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.jqa:empty{display:none}.jqy{font-weight:700;color:light-dark(#1f7a4a,#7fd6a5)}.jqa .jyes{all:unset;cursor:pointer;background:#ba132f;color:#fff;font-weight:700;padding:11px 18px}.jqa .jyes:focus-visible{outline:2px solid currentColor;outline-offset:2px}.jqa .jyes[disabled]{opacity:.5}
@keyframes jt{from{background-position:120% 0}to{background-position:-60% 0}}@media (prefers-reduced-motion:reduce){.jt .now .bar::after{animation:none;display:none}}@media (max-width:560px){.jt{padding:10px 8px;font-size:11.5px}.jt .bar{height:36px}.jt small{display:none}}`;
  function style() { if (document.getElementById("jt-css")) return; const s = document.createElement("style"); s.id = "jt-css"; s.textContent = CSS; document.head.append(s); }
  /* The bar. With `tap`, each step is a button that sets it. */
  function bar(job, tap) {
    const cur = of(job.step), at = job.at || {}, five = STEPS.filter((s) => s[1] < 4).concat([of(job.step === "delivered" ? "delivered" : last(job))]);
    return `<ol class="jt" aria-label="Job status">${five.map((s) => { const c = s[1] < cur[1] ? "past" : s[1] === cur[1] ? "now" : "next", In = `<span class="bar">${pic(s[6])}</span><b>${s[2]}</b>${c !== "next" && at[s[0]] ? `<small data-noi18n>${esc(when(at[s[0]]))}</small>` : ""}`; return `<li class="${c}"${c === "now" ? ' aria-current="step"' : ""}>${tap ? `<button type="button" data-step="${s[0]}">${In}</button>` : In}</li>`; }).join("")}</ol>`;
  }
  /* ── Cres ── */
  const JOB = /\b(order|job|print(s|ed|ing)?|request|ticket|project|cards?|flyers?|pedido|orden|trabajo|impresi[oó]n(es)?|imprim\w+|solicitud|ticket|proyecto|tarjetas?|volantes?)\b/i, ASK = /\b(status|where|when|ready|done yet|how('s| is)|update|progress|track|finished|arriv\w+|estado|estatus|d[oó]nde|cu[aá]ndo|list[oa]s?|c[oó]mo va|avance|progreso|termin\w+|lleg\w+)\b/i;
  const wants = (q) => String(q).length < 160 && ASK.test(q) && JOB.test(q);
  /* null when no ticket has a job on it, so Cres answers as usual. */
  function answer(tickets, es) {
    const L = tickets.filter((t) => t && !t.archived && isOn(t.job)).sort((a, b) => (a.job.step === "delivered") - (b.job.step === "delivered") || Object.values(b.job.at || {}).sort().pop().localeCompare(Object.values(a.job.at || {}).sort().pop())).slice(0, 5); if (!L.length) return null;
    const line = (t) => { const s = of(t.job.step), at = (t.job.at || {})[t.job.step], no = t.no ? "#" + String(t.no).padStart(4, "0") + " " : ""; return `${no}${t.name || (es ? "Tu trabajo" : "Your job")}: ${es ? s[5] : s[4]}${at ? ` (${es ? "desde el" : "since"} ${new Date(at).toLocaleDateString(es ? "es" : "en-US", { month: "short", day: "numeric" })})` : ""}.`; };
    return (L.length > 1 ? (es ? "Así van tus trabajos:" : "Here’s where your jobs are:") + "\n" : "") + L.map(line).join("\n") + "\n" + (es ? "También lo ves en la barra de tu solicitud, en Mensajes." : "You can also see it on the bar in your ticket, under Messages.");
  }
  /* ── quotes ── One is on the ticket only once it's sent:  .quote = { id, at, items: [{ desc, qty, price }], currency }.  Drafts stay in settings/quotes, which
     clients never get. The client's yes is a message from them in the ticket that names the quote, so it can't be mistaken for a yes to an older one. */
  const quoteId = () => "Q" + Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
  const total = (q) => Math.round((q.items || []).reduce((n, i) => n + (+i.qty || 0) * (+i.price || 0), 0) * 100) / 100;
  const cash = (n, c) => { try { return new Intl.NumberFormat(typeof document === "undefined" ? "en-US" : document.documentElement.lang || undefined, { style: "currency", currency: c || "USD" }).format(n); } catch (e) { return (c || "") + " " + (+n || 0).toFixed(2); } };
  const each = (n, c) => { try { return new Intl.NumberFormat(typeof document === "undefined" ? "en-US" : document.documentElement.lang || undefined, { style: "currency", currency: c || "USD", maximumFractionDigits: 4 }).format(+n || 0); } catch (e) { return cash(n, c); } };
  const yes = (q, es) => (es ? `Acepto la cotización ${q.id} por ${cash(total(q), q.currency)}.` : `I accept quote ${q.id} for ${cash(total(q), q.currency)}.`);
  const accepted = (q, msgs) => (q && (msgs || []).filter((m) => m && m.from === "client" && new RegExp("^(I accept quote|Acepto la cotización) " + q.id + " ").test(m.text || "")).map((m) => m.at).sort()[0]) || null;
  /* What it costs the studio, item by item. Never given to the client's page. */
  const costs = (e, cur) => (e && (e.costs || []).some((c) => c && c.length) ? `<details class="jqc"><summary>How you got this price (only you see it)</summary><ul>${e.costs.map((c, n) => (c || []).map((x) => `<li><span data-noi18n>${esc((e.costs.length > 1 ? (e.items[n] || {}).desc + ": " : "") + x.desc)}${+x.qty !== 1 ? " (" + esc(x.qty) + ")" : ""}</span><span data-noi18n>${esc(cash(x.qty * x.price, cur))}</span></li>`).join("")).join("")}</ul></details>` : "");
  function quoteCard(q, ok, acts, inside, fold) { const n = (q.items || []).length;
    return `<div class="jq"><div class="jqh"><b><span>Quote</span> <span data-noi18n>${esc(q.id)}</span></b><b data-noi18n>${esc(cash(total(q), q.currency))}</b></div>${fold ? `<details class="jqc jqi"><summary>${n === 1 ? "What’s in it" : `<span>What’s in it</span> <span data-noi18n>(${n})</span>`}</summary>` : ""}<ul>${(q.items || []).map((i) => `<li><span><span data-noi18n>${esc(i.desc)}</span>${i.ship ? "" : `<small><span data-noi18n>${esc((+i.qty || 0).toLocaleString())}</span> <span>at</span> <span data-noi18n>${esc(each(i.price, q.currency))}</span> <span>each</span></small>`}</span><b data-noi18n>${esc(cash((+i.qty || 0) * (+i.price || 0), q.currency))}</b></li>`).join("")}</ul>${inside || ""}${fold ? "</details>" : ""}<div class="jqa">${ok ? `<span class="jqy"><span>Accepted</span> <span data-noi18n>${esc(when(ok))}</span></span>` : ""}${acts || ""}</div></div>`;
  }
  root.cbJob = { quoteId, total, cash, each, yes, accepted, quoteCard, costs, STEPS, of, last, shipIt, isOn, set, forward, bar, style, wants, answer };
})(typeof window === "undefined" ? globalThis : window);
