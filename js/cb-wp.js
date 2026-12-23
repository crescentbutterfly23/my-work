/* Web builder: a client's WordPress site (worker/wordpress.js). Optional: with nothing connected the builder works as always.
   A page opened from WordPress keeps the site's own menu and footer around it; only the page's own content is ever sent back. */
(() => {
  const say = (t) => String(t || "").replace(/\s+/g, " ").trim(), esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SKIP = "script,style,noscript,template,link,meta", textOf = (el) => { const c = el.cloneNode(true); c.querySelectorAll(SKIP).forEach((n) => n.remove()); return say(c.textContent); };

  /* find where the page's own content sits inside the whole page. Every one of its parts must match exactly, so nothing of the theme
     (a title, share buttons, the menu) is ever taken for content. No sure match = null, and the page can only be saved as a new draft. */
  const all = (n) => n.querySelectorAll("*:not(script,style,noscript,template,link,meta)").length;
  function mark(doc, rendered) {
    const t = new DOMParser().parseFromString("<body>" + (rendered || ""), "text/html").body, top = [...t.children].filter((c) => !c.matches(SKIP)), want = top.map(textOf), size = all(t); if (!top.length) return null;
    const lead = [...t.children].indexOf(top[0]), trail = t.children.length - 1 - [...t.children].indexOf(top[top.length - 1]);
    let best = null; // the smallest place where all the parts sit next to each other
    for (const el of [doc.body, ...doc.body.querySelectorAll("*")]) { if (el.matches(SKIP) || el.closest("svg")) continue; const kids = [...el.children].filter((c) => !c.matches(SKIP)); if (kids.length < top.length) continue;
      for (let i = 0; i + top.length <= kids.length; i++) { if (kids[i].tagName !== top[0].tagName) continue; const run = kids.slice(i, i + top.length);
        if (run.every((k, j) => k.tagName === top[j].tagName && textOf(k) === want[j]) && run.reduce((n, k) => n + 1 + all(k), 0) >= size) best = { el, run, whole: kids.length === top.length }; } }
    if (!best) return null; let { el, run, whole } = best;
    if (whole && el !== doc.body && textOf(el) === want.join("").replace(/\s+/g, " ").trim()) { el.setAttribute("data-cb-wp", ""); return el; }
    let a = run[0], z = run[run.length - 1]; for (let i = 0; i < lead && a.previousElementSibling && a.previousElementSibling.matches(SKIP); i++) a = a.previousElementSibling; for (let i = 0; i < trail && z.nextElementSibling && z.nextElementSibling.matches(SKIP); i++) z = z.nextElementSibling;
    const box = doc.createElement("div"); box.setAttribute("data-cb-wp", ""); box.style.display = "contents"; a.before(box); for (let n = a, x; n; n = x) { x = n === z ? null : n.nextSibling; box.append(n); } return box; }
  /* the content's own scripts: the builder keeps them aside, and they go back with it */
  const OURS = (s) => s.id === "cb-logic" || /\/js\/cb-(site|chat|form)\.js/.test(s.getAttribute("src") || "");
  const scriptsOf = (rendered) => [...new DOMParser().parseFromString(rendered || "", "text/html").querySelectorAll("script")].filter((s) => !OURS(s)).map((s) => s.outerHTML);

  /* keep a page's styles inside the page, so they can't change the site's menu or footer */
  const cut = (s) => { const out = []; let d = 0, q = "", cur = ""; for (const ch of s) { if (q) { if (ch === q) q = ""; } else if (ch === '"' || ch === "'") q = ch; else if ("([".includes(ch)) d++; else if (")]".includes(ch)) d--; if (ch === "," && !d && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
  function scope(css, box = ".cb-wp") { const sh = new CSSStyleSheet(); sh.replaceSync(css);
    const one = (s) => { s = s.trim(); const m = /^(:root|html|body)(?![\w-])((?:\s+body(?![\w-]))?)(.*)$/s.exec(s); return m ? box + m[3] : box + " " + s; };
    const walk = (rules) => [...rules].map((r) => { if (r.selectorText !== undefined && r.style) return cut(r.selectorText).map(one).join(",") + "{" + r.style.cssText + (r.cssRules && r.cssRules.length ? [...r.cssRules].map((x) => x.cssText).join("") : "") + "}";
      if (r.cssRules && !/^@(keyframes|-webkit-keyframes)/i.test(r.cssText)) return r.cssText.slice(0, r.cssText.indexOf("{") + 1) + walk(r.cssRules) + "}"; return r.cssText; }).join("\n");
    return walk(sh.cssRules); }

  const abs = (root, base) => { if (!base) return; const fix = (v) => { try { return /^(#|data:|mailto:|tel:|javascript:|blob:)/i.test(v) || !v ? v : new URL(v, base).href; } catch (e) { return v; } };
    root.querySelectorAll("[src],[href],[poster],[srcset]").forEach((n) => { for (const a of ["src", "href", "poster"]) if (n.hasAttribute(a) && !(n instanceof SVGElement)) n.setAttribute(a, fix(n.getAttribute(a))); if (n.hasAttribute("srcset")) n.setAttribute("srcset", n.getAttribute("srcset").split(/,\s+/).map((p) => { const [u, ...r] = p.trim().split(/\s+/); return [fix(u), ...r].join(" "); }).join(", ")); }); };

  /* what gets saved. html = the exported page, css = what the builder added, back = put it back into its own page */
  function build({ html, css, back, trim, base, scripts }) {
    const d = new DOMParser().parseFromString(html, "text/html"), ours = [...d.body.querySelectorAll("script")].filter(OURS), recipe = ours.filter((s) => s.id === "cb-logic").pop(), tail = [...new Set([...(back && scripts || []), ...ours.filter((s) => s.id !== "cb-logic" || s === recipe).map((s) => s.outerHTML)])];
    let box = back ? d.querySelector("[data-cb-wp]") : d.body, links = "";
    if (!box) throw new Error("The part of this page that belongs to WordPress was removed. Save it as a new draft page instead.");
    box.querySelectorAll("script").forEach((s) => s.remove());
    // blocks added here sit beside the content on the page; they're saved inside it, still as wide as the screen
    let wide = ""; if (back) { let low = null; for (const n of [...d.querySelectorAll("[data-cb-add]")]) { if (box.contains(n)) { n.removeAttribute("data-cb-add"); continue; } const above = n.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING; n.removeAttribute("data-cb-add"); n.classList.add("cb-full"); wide = wide.includes("cb-full") ? wide : wide + ".cb-wp>.cb-full{width:100vw;max-width:none;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw)}";
      const kid = [...box.children].filter((x) => !x.matches(SKIP)), into = kid.length === 1 && kid[0].classList.contains("cb-wp") ? kid[0] : box; if (above) { if (low && low.parentNode === into) low.after(n); else into.prepend(n); low = n; } else into.append(n); } }
    // a copied page's own scripts don't come along: take out its loading screen, and show what was waiting to fade in
    d.querySelectorAll("[data-cb-gone]").forEach((n) => n.remove()); if (d.querySelector("[data-cb-show]")) wide += ".cb-wp [data-cb-show]{opacity:1!important;transform:none!important}";
    if (!back) { if (trim) [...box.children].filter((n) => n.matches("header,[role=banner],footer,[role=contentinfo]")).forEach((n) => n.remove());
      links = [...d.head.querySelectorAll('link[rel="stylesheet"][href]')].map((l) => `<link rel="stylesheet" href="${esc(new URL(l.getAttribute("href"), base || location.href).href)}">`).join("\n"); }
    abs(box, base); d.querySelectorAll("[data-cb-wp]").forEach((n) => n.removeAttribute("data-cb-wp"));
    const own = css.trim() || wide ? `<style>\n${(css.trim() ? scope(css) : "").replace(/<\/style/gi, "<\\/style")}\n${wide}\n</style>` : "";
    // saved from here before: it's already inside its own box
    const kids = [...box.children].filter((n) => !n.matches("script")), inner = kids.length === 1 && kids[0].classList.contains("cb-wp") ? kids[0].innerHTML : box.innerHTML;
    return `<div class="cb-wp">\n${[links, own].filter(Boolean).join("\n")}\n${inner.trim()}\n${tail.join("\n")}\n</div>`.replace(/<!--\s*\/?wp:[\s\S]*?-->/g, ""); }

  /* everything around the content, to notice changes that can't be saved */
  const around = (html) => { const d = new DOMParser().parseFromString(html, "text/html"), b = d.querySelector("[data-cb-wp]"); if (!b) return ""; b.innerHTML = ""; d.querySelectorAll("script,style,[data-cb-add]").forEach((n) => n.remove()); d.querySelectorAll("[data-e]").forEach((n) => n.removeAttribute("data-e")); return say(d.body.innerHTML); };

  /* a style changed here on something outside the content (only changed parts keep their marker when exported) */
  const styledOutside = (html) => { const d = new DOMParser().parseFromString(html, "text/html"), b = d.querySelector("[data-cb-wp]"); return !!b && [...d.querySelectorAll("[data-e]")].some((n) => !b.contains(n) && !n.closest("[data-cb-add]")); };

  /* photos that live in the studio go into WordPress's own photo library */
  const PIC = /data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+|(?:https?:\/\/[\w.-]+)?\/calendar\/m\/[0-9a-f]{32}\.(?:png|jpe?g|webp|gif|avif)/gi;
  const pics = (html) => [...new Set(html.match(PIC) || [])].filter((u) => !/^https?:/i.test(u) || u.startsWith(location.origin + "/"));
  const b64 = (blob) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = bad; r.readAsDataURL(blob); });
  async function movePics(html, sent, post, tell) { const L = pics(html); let n = 0;
    for (const u of L) { const k = u.startsWith("data:") ? "d" + u.length + u.slice(-48) : u.replace(location.origin, ""); if (!sent[k]) { tell(`Uploading photo ${n + 1} of ${L.length}…`); const r = await fetch(u); if (!r.ok) throw new Error("A photo on this page couldn’t be opened, so nothing was saved."); const blob = await r.blob(); sent[k] = (await post({ op: "media", type: blob.type, name: k.startsWith("d") ? "photo" : k.split("/").pop(), data: await b64(blob) })).url; }
      html = html.split(u).join(sent[k]); n++; }
    return html; }
  window.cbWp = { mark, scriptsOf, styledOutside, scope, build, around, movePics, pics };
})();
