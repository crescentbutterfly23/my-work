/* Studio header — the one bar that links every studio tool.
   The server adds this script only for the signed-in designer, so public
   visitors never see it. */
(function () {
  if (window.__cbBar || window.top !== window) return; window.__cbBar = true;
  const P = location.pathname;
  // Grouped like the work: clients, social, portfolio, tools.
  const NAV = [
    ["Today", "/desk/", (p) => p === "/desk/" || p === "/desk/index.html"],
    ["Clients", [
      ["All clients", "/desk/clients.html", (p) => p.startsWith("/desk/clients")],
      ["Messages", "/desk/messages.html", (p) => p.startsWith("/desk/messages")],
      ["Brand kits", "/desk/brands.html", (p) => p.startsWith("/desk/brands") || /brand-kit|\/Website\/brand|\/calendar\/brand/.test(p)],
    ]],
    ["Social", [
      ["Content calendar", "/calendar/", (p) => p === "/calendar/" || p === "/calendar/index.html"],
      ["Templates", "/desk/templates.html", (p) => p.startsWith("/desk/templates")],
    ]],
    ["Portfolio", "/admin.html", (p) => /^\/(admin|project-edit)/.test(p)],
    ["Tools", [
      ["Typography", "/assets/projects/typography-tool.html", (p) => p.includes("typography-tool")],
      ["Mold Box", "/assets/projects/mold-box-studio.html", (p) => p.includes("mold-box-studio")],
      ["Mockups", "/mockups/", (p) => p.startsWith("/mockups")],
    ]],
  ];
  const css = `
#cb-bar{position:sticky;top:0;z-index:2147483000;display:flex;align-items:center;gap:6px;height:48px;padding:0 10px 0 12px;background:#14100f;color:#f4ece2;font:600 13px/1 Inter,"Avenir Next","Segoe UI",system-ui,sans-serif;box-shadow:0 2px 0 #ba132f;-webkit-font-smoothing:antialiased}
#cb-bar *{box-sizing:border-box;margin:0}
#cb-bar a{color:inherit;text-decoration:none}
#cb-bar .cb-home{display:flex;align-items:center;gap:8px;flex:none;padding-right:8px;margin-right:2px;border-right:1px solid rgba(244,236,226,.2)}
#cb-bar .cb-home img{width:28px;height:auto;display:block}
#cb-bar .cb-home b{font:400 15px/1 "Archivo Black",Impact,sans-serif;letter-spacing:-.02em;text-transform:uppercase}
#cb-bar nav{display:flex;gap:2px;flex:1;min-width:0;flex-wrap:nowrap}
#cb-bar nav::-webkit-scrollbar{display:none}
#cb-bar nav a{flex:none;padding:8px 11px;border-radius:999px;white-space:nowrap;color:rgba(244,236,226,.78)}
#cb-bar nav a:hover,#cb-bar nav a:focus-visible{color:#fff;background:rgba(244,236,226,.12);outline:none}
#cb-bar nav a[aria-current=page]{background:#f9c4d6;color:#14100f}
#cb-bar .cb-tools{position:relative;flex:none}
#cb-bar .cb-tools>button{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;padding:8px 11px;border-radius:999px;color:rgba(244,236,226,.78);font:inherit}
#cb-bar .cb-tools>button:hover,#cb-bar .cb-tools>button:focus-visible,#cb-bar .cb-tools>button[aria-expanded=true]{color:#fff;background:rgba(244,236,226,.12)}
#cb-bar .cb-tools>button.on{background:#f9c4d6;color:#14100f}
#cb-bar .cb-tools svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2.2}
#cb-bar .cb-menu{position:absolute;left:0;top:calc(100% + 8px);min-width:190px;background:#14100f;border:1px solid rgba(244,236,226,.18);border-radius:12px;padding:6px;display:grid;gap:2px;box-shadow:0 12px 30px rgba(0,0,0,.35)}
#cb-bar .cb-menu[hidden]{display:none}
#cb-bar .cb-menu a{padding:10px 12px;border-radius:8px;color:rgba(244,236,226,.85)}#cb-bar .cb-menu a:hover,#cb-bar .cb-menu a:focus-visible{background:rgba(244,236,226,.12);color:#fff;outline:none}
#cb-bar .cb-menu a[aria-current=page]{background:#f9c4d6;color:#14100f}
#cb-bar .cb-site{flex:none;padding:8px 10px;color:rgba(244,236,226,.78);white-space:nowrap}
#cb-bar .cb-site:hover{color:#fff}
@media (max-width:640px){#cb-bar{padding:0 6px;gap:2px}#cb-bar nav a,#cb-bar .cb-tools>button{padding:7px 7px;font-size:12.5px}#cb-bar .cb-tools svg{width:10px;height:10px}#cb-bar .cb-menu{position:fixed;left:8px;right:8px;top:52px;min-width:0}#cb-bar .cb-home b,#cb-bar .cb-site{display:none}#cb-bar .cb-home{border-right:0;padding-right:2px}}
@media print{#cb-bar{display:none}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const bar = document.createElement("div"); bar.id = "cb-bar"; bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", "Studio");
  bar.innerHTML = `<a class="cb-home" href="/desk/" aria-label="Studio home"><img src="/assets/mark_embossed.png" alt=""><b>Studio</b></a>
  <nav>${NAV.map(([n, h, on], i) => Array.isArray(h)
    ? `<div class="cb-tools"><button type="button" aria-haspopup="true" aria-expanded="false" data-m="${i}"${h.some(([, , f]) => f(P)) ? ' class="on"' : ""}>${n} <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg></button><div class="cb-menu" role="menu" hidden>${h.map(([sn, sh, so]) => `<a role="menuitem" href="${sh}"${so(P) ? ' aria-current="page"' : ""}>${sn}</a>`).join("")}</div></div>`
    : `<a href="${h}"${on(P) ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>

  <a class="cb-site" href="/" target="_blank" rel="noopener">Public site ↗</a>`;
  const menus = [...bar.querySelectorAll(".cb-tools")];
  const closeAll = (except) => menus.forEach((m) => { if (m !== except) { m.querySelector(".cb-menu").hidden = true; m.querySelector("button").setAttribute("aria-expanded", "false"); } });
  menus.forEach((m) => { const b = m.querySelector("button"), menu = m.querySelector(".cb-menu");
    b.onclick = (e) => { e.stopPropagation(); const open = menu.hidden; closeAll(m); menu.hidden = !open; b.setAttribute("aria-expanded", String(open)); if (open) menu.querySelector("a").focus(); }; });
  document.addEventListener("click", (e) => { if (!bar.contains(e.target)) closeAll(); });
  bar.addEventListener("keydown", (e) => { if (e.key === "Escape") { const o = menus.find((m) => !m.querySelector(".cb-menu").hidden); closeAll(); if (o) o.querySelector("button").focus(); } });
  const put = () => {
    if (!document.head.contains(st)) document.head.appendChild(st);
    document.body.prepend(bar);
    const c = bar.querySelector("[aria-current]"), nav = bar.querySelector("nav");
    if (c) nav.scrollLeft = c.offsetLeft - nav.clientWidth / 2 + c.offsetWidth / 2;
  };
  document.body ? put() : addEventListener("DOMContentLoaded", put);
  // Some tools rebuild their whole page after loading; put the bar back if it disappears.
  setInterval(() => { if (document.body && !document.getElementById("cb-bar")) put(); }, 700);
})();
