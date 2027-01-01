/* dropdowns everywhere: our own arrow with room on its right (the browser's sat against the edge) */
(() => { const s = document.createElement('style'); s.textContent = 'select:not([multiple]):not([size]){-webkit-appearance:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23888%27 stroke-width=%273%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 14px center!important;background-size:12px!important;padding-right:38px!important}'; (document.head || document.documentElement).append(s); })();
/* remember the last Studio page, so "‹ Studio" in a client dashboard returns there */
{ const keep = () => { try { if (location.pathname.startsWith("/desk/")) sessionStorage.setItem("cb-last-desk", location.pathname + location.search + location.hash); } catch (e) {} }; keep(); addEventListener("hashchange", keep); addEventListener("pagehide", keep); }
/* files that do not load say why (studio server offline / file gone) */
if (!document.querySelector('script[src*="cb-missing"]')) { const s = document.createElement('script'); s.src = '/js/cb-missing.js?v=1'; document.head.append(s); }
if (!document.querySelector('script[src*="cb-empty"]')) { const s = document.createElement('script'); s.src = '/js/cb-empty.js?v=1'; document.head.append(s); } // a small drawing where there is nothing to show
if (!document.querySelector('script[src*="cb-keepscroll"]')) { const s = document.createElement('script'); s.src = '/js/cb-keepscroll.js?v=1'; document.head.append(s); } // arrow keys in number boxes never scroll the panel
if (!document.querySelector('script[src*="cb-keeptyping"]')) { const s = document.createElement('script'); s.src = '/js/cb-keeptyping.js?v=1'; (document.head || document.documentElement).append(s); } // windows ask before throwing away typing
if (!document.querySelector('script[src*="cb-feel"]')) { const s = document.createElement('script'); s.src = '/js/cb-feel.js?v=1'; (document.head || document.documentElement).append(s); } // phone and email boxes, recent searches, loading shapes, upload progress
if (!document.querySelector('script[src*="cb-tips"]')) { const s = document.createElement('script'); s.src = '/js/cb-tips.js?v=2'; (document.head || document.documentElement).append(s); } // setting help behind (i) buttons
/* in-app dialogs (prompt / confirm / alert replacements) */
if (!window.cbAsk && !document.querySelector('script[src*="cb-dialog"]')) { const s = document.createElement('script'); s.src = '/js/cb-dialog.js?v=2'; document.head.append(s); }
/* Studio navigation — added by the server for the signed-in designer only.
   Desktop: a sidebar on the left. Phone: a bottom tab bar, with "More" as a sheet. */
(function () {
  if (window.__cbBar || window.top !== window) return; window.__cbBar = true;
  const P = location.pathname, TOOL = /^\/desk\/tool/.test(P) ? new URLSearchParams(location.search).get("t") : ""; // one Workshop tool on its own (desk/tool.html)
  const SOC = /^\/desk\/social/.test(P) ? new URLSearchParams(location.search).get("t") || "captions" : ""; // one social tool on its own (desk/social.html)
  const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    today: I('<path d="M4 11l8-6.5L20 11"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'),
    invoices: I('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
    tools: I('<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.7-.7-2.6z"/>'),
    team: I('<circle cx="12" cy="8" r="3"/><path d="M6.5 19c.5-3 2.7-5 5.5-5s5 2 5.5 5"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M2 18c.3-1.8 1.4-3 3-3.3M22 18c-.3-1.8-1.4-3-3-3.3"/>'),
    clients: I('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 6.2M17.5 14.8c1.7.6 2.7 2.2 3 4.7"/>'),
    messages: I('<path d="M4 5.5h16v10H9.5L5.5 19v-3.5H4z"/>'),
    tasks: I('<rect x="3.5" y="4" width="5" height="16" rx="1"/><rect x="9.5" y="4" width="5" height="11" rx="1"/><rect x="15.5" y="4" width="5" height="7" rx="1"/>'),
    assets: I('<rect x="3.5" y="3.5" width="7" height="7"/><rect x="13.5" y="3.5" width="7" height="7"/><rect x="3.5" y="13.5" width="7" height="7"/><rect x="13.5" y="13.5" width="7" height="7"/>'),
    pbrands: I('<rect x="3.5" y="8" width="17" height="11.5" rx="1.5"/><path d="M9 8V5.5h6V8M3.5 12.5h17M12 11.2v2.6"/>'),
    brand: I('<path d="M12 3.2c-5 0-9 3.5-9 8.1 0 4.3 3.3 7.6 7.6 7.6 1.3 0 2-.8 2-1.7 0-1.3-1.2-1.7-1.2-2.9 0-1 .8-1.7 1.8-1.7h2.4c2.5 0 4.4-1.6 4.4-4C20 5.7 16.4 3.2 12 3.2z"/><circle cx="7.4" cy="11.3" r="1.25" fill="currentColor" stroke="none"/><circle cx="9" cy="7.6" r="1.25" fill="currentColor" stroke="none"/><circle cx="12.8" cy="6.5" r="1.25" fill="currentColor" stroke="none"/><circle cx="16.3" cy="8.2" r="1.25" fill="currentColor" stroke="none"/>'),
    calendar: I('<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
    academy: I('<path d="M3 9l9-4.5L21 9l-9 4.5z"/><path d="M7 11.2V16c1.4 1.3 3 2 5 2s3.6-.7 5-2v-4.8M21 9v5"/>'),
    captions: I('<path d="M4 6h16M4 11h16M4 16h9"/><path d="M17 15v5M14.5 17.5h5"/>'),
    stories: I('<rect x="7" y="3.500" width="10" height="17" rx="2"/><path d="M3.500 7v10M20.500 7v10"/>'),
    results: I('<path d="M4 20h16"/><path d="M6.500 20v-6M12 20V9M17.500 20V4.500"/>'),
    pages: I('<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>'),
    byhand: I('<path d="M12 15V4M8 7.500l4-4 4 4"/><path d="M6 11H5v9h14v-9h-1"/>'),
    canvas: I('<rect x="3" y="3" width="8" height="10" rx="1"/><rect x="13" y="3" width="8" height="6" rx="1"/><rect x="13" y="11" width="8" height="10" rx="1"/><rect x="3" y="15" width="8" height="6" rx="1"/>'),
    catalog: I('<path d="M5 4h11l3 3v13H5z"/><path d="M8 9h8M8 13h8M8 17h5"/>'),
    templates: I('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.5h16M9.5 9.5V20"/>'),
    web: I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h8M8 16h5"/>'),
    portfolio: I('<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'),
    type: I('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'),
    mold: I('<path d="M12 3.5l8 4.5v8l-8 4.5L4 16V8z"/><path d="M4 8l8 4.5L20 8M12 12.5v8"/>'),
    voice: I('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>'),
    stand: I('<path d="M3 20h18l-2-5H5z"/><rect x="8" y="4" width="8" height="8" rx="1"/><path d="M12 12v3"/>'),
    mockups: I('<rect x="3.5" y="5" width="17" height="12" rx="1.5"/><path d="M8 20h8M12 17v3"/>'),
    cres: '<svg viewBox="0 0 715.25 811.63" aria-hidden="true" style="fill:currentColor;stroke:none"><path d="M674.74,612.47c2.66,47.27-21.83,91.22-62.62,114.28-19.87,11.23-42.44,17.25-65.78,17.26l-313.18.11-90.82,65.12c-5.96,4.28-13.95,2.12-19.01-1-6.29-3.89-7.03-10.42-7-17.55l.19-47.89c-52.46-4.02-97.33-36.17-111.69-87.7-14.4-51.68,3.7-110.4,49.53-141.07-12.3-27.77,5.2-56.53,30.03-71.45-8.98-20.18-13.26-40.63-12.39-62.35,2.93-73.47,43.08-139.93,105.64-178.06,20.84-12.7,42.9-21.88,67.31-28.33-5.87-26-16.63-56.45-36.97-74.44-11.9-9.45-27-11.6-41.11-5.78-7.02,2.9-13.03,7.2-19.23,11.62-14.53,10.33-30.68,16.71-48.61,15.85-27.22-1.3-49.13-22.92-48.64-50.47.31-17.57,9.11-32.9,21.61-45.11C89.93,7.97,114.44-.46,139.88.02c51.8.97,93.75,32.77,120.96,75.48,17.46,27.89,29.41,58.03,36.42,90.83,27.46-1.87,54.56-2.1,82.39.23,4.54-22.28,11.45-42.67,21.15-62.8,9.44-19.98,20.47-38.38,35.48-54.46,16.87-18.4,36.48-32.39,59.85-41.15,36.91-13.84,78.39-11.03,107.58,16.08,11.72,10.88,20.37,24.36,22.66,40.21,2.34,16.16-2.37,31.56-13.15,43.05-10.53,11.23-25.44,17.3-41.86,16.02-12.57-.98-24.56-4.78-34.84-12.04l-17.53-12.38c-16.27-11.49-36.86-11.31-51.63,2.36-18.06,16.72-29.37,46.93-35.05,72.29,37.19,9.68,71.09,26.79,99.42,52.39,40.69,36.78,66.56,86.57,72.43,141.19,1.83,17.01.97,33.4-2.79,49.92l-8.63,25.17c25.36,15.06,42.36,45.13,29.21,72.89,31.47,22.74,50.57,57.74,52.79,97.16ZM245.86,114.48c13.13,25.21,11.91,27.28,17.19,48.1,1.07,4.22,5.32,6.45,9.39,6.46,2.7,0,7.7-2.72,7.24-6.85-6.17-54.86-28.18-83.61-73.74-116.74-35.05-25.49-85.26-35.13-118.22-5.16-8.74,7.94-15.1,18.37-15.62,30.28-.7,15.8,12.38,27.92,27.97,28.55,13.21.53,25.32-4.59,35.97-12.45,10.96-8.09,22.06-14.69,35.76-17.17,34.96-6.33,58.54,15.18,74.06,44.99ZM535.09,83.87l17.42,11.64c8.94,4.85,19.29,7.46,29.32,5.36,18.51-3.88,28.19-22.92,21.53-40.24-4.47-11.62-12.2-20.54-22.83-27.24-39-24.59-90.51-7-122.71,23.32-11.36,10.7-24,24.93-32.24,38.3-19.17,31.12-21,35.93-26.28,64.11-.88,4.67-.2,9.78,5.67,11.15,2.47.58,8.3-.58,9.52-4.11,12.59-36.39,11.06-42.73,34.11-71.61,23.31-29.21,57.06-34.03,86.49-10.69ZM474.4,482.34c13.91-39.15,57.64-57.51,96.21-48.56,4.18-4.75,6.58-10.24,8.26-16.14,5.09-17.83,5.69-35.3,3.05-53.71-12.18-84.87-71.96-148.2-155.41-168.69-12.95-3.58-25.21-3.06-49.88-6.97-25.99-2.04-51.48-2.12-76.82.17-18.47,1.72-37.25,4.75-49,6.91-25.67,6.47-49.24,16.57-70.86,31.17-49.92,33.72-81.52,88.49-86.11,148.6-1.43,18.67,1.32,44.22,12.17,59.17,38.97-8.71,82.22,9.32,95.95,48.18l272.44-.15ZM170.91,515.36c9.04-5.79,14.02-15.94,11.16-26.43-2.11-7.72-6.25-14.45-12.14-19.81-24.61-22.41-62.62-22.85-86.62.46-10.06,9.76-16.11,26.57-8.36,38.52,4.64,7.15,12.17,11.33,20.29,13.76,22.52,6.73,56.01,6.09,75.67-6.5ZM596.25,514.04c8.85-7.3,11.57-18.3,7.28-29.12-4.65-11.75-13.91-20.73-25.42-26.39-21.65-10.63-46.7-7.96-66.39,5.89-7.22,5.08-12.55,11.83-16.12,19.82-5.39,12.06-.9,24.76,10.37,31.7,22.69,13.97,71.33,13.72,90.28-1.9ZM246.51,722.4l223.91-.14,83-.67c24.31-.2,47.24-10.56,65.16-26.3,20.99-18.43,32.97-43.42,34.33-71.42,1.68-34.91-15.36-72.68-45.95-91.85-24.18,15.95-58.12,16.46-86.59,11.32-21.54-5.25-41.09-16.24-46.5-39.03H202.63c-5.52,22.85-25.04,34.03-47.66,39.08-28.89,5.17-62.1,4.75-86.95-11.93-14.32,8.77-25.2,20.37-32.93,34.91-28.41,53.41-11.35,120.68,46.05,145.42,15.28,6.58,30.95,9.44,47.63,9.65,4.96-.23,8.97,3.46,8.98,8.55l.06,55.67,87.65-63.09,21.04-.18Z"/><path d="M639.92,264.34c-5.71,1.94-11.02-1.52-13.28-5.6s-1.42-11.01,3.64-13.57l61.69-31.16c7.93-4.01,16.74-.97,21.12,6.28,3.84,6.37,2.93,18.19-5.67,21.11l-67.5,22.94Z"/><path d="M619.92,225.23c-4.44,4.8-8.84,7.53-14.94,4.06-3.96-2.25-7.6-8.51-4.22-13.65l35.23-53.64c4.48-6.82,15.35-5.47,20.68-1.31,6.02,4.71,9.04,15.01,3.27,21.25l-40.02,43.28Z"/><circle cx="214.11" cy="618.38" r="29.29"/><circle cx="339.06" cy="618.36" r="29.23"/><circle cx="464.11" cy="618.4" r="29.19"/><path d="M250.63,363.43c-19.03-18.37-47.76-20.23-68.89-4.16-9.42,7.16-15.77,16.13-21.38,26.67-1.23,2.32-6.38,2.95-8.43,1.78s-5.14-5.12-4.72-8.63c4.06-34.12,33.81-60.38,68.37-59.41,50.28,1.41,71.21,57.47,55.35,61.25-3.25.78-6.42-.88-8.26-3.54-3.65-5.27-7.51-9.58-12.04-13.96Z"/><path d="M516.5,384.29c-15.5-31.14-49.25-46.18-78.69-28.84-9.31,5.48-16.59,12.61-22.34,21.69-1.96,3.1-5.66,4.58-8.89,3.56-11.04-3.49-2.68-27.08,10.54-40.88,21.15-22.09,54.48-26.81,80.68-10.77,29.05,17.79,39.53,54.73,27.86,58.84-3.48,1.23-7.45-.17-9.17-3.61Z"/><path d="M388.58,402.81c-2.18,6.72-7.36,11.62-12.65,15.75-26.13,20.45-64.05,16.16-84.68-9.84-2.99-3.77-4.06-8.44-1.91-12.98,1.14-2.41,4.7-4.65,6.89-4.78,3.06-.19,6.28,1.05,8.28,3.38,17.64,20.52,48.12,21.13,66.73,1.32,3.31-3.52,6.67-6.08,11.78-4.22,3.36,1.22,7.29,6.02,5.55,11.37Z"/></svg>', // Cres's own icon (from the studio's artwork)
    pricejob: I('<path d="M12.5 3.5H20v7.5l-9 9L3.500 12.500z"/><circle cx="16" cy="8" r="1.300"/><path d="M9 12.500l3 3"/>'), printshop: I('<path d="M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>'),
    inventory: I('<path d="M4 8l8-4.5L20 8v8l-8 4.5L4 16z"/><path d="M4 8l8 4.5L20 8M12 12.5v8M8 5.8l8 4.4"/>'), widgets: I('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><rect x="9" y="6" width="6" height="5" rx="1"/><path d="M9 14.5h6M9 17.5h4"/>'), vtuber: I('<circle cx="12" cy="12.5" r="6"/><path d="M4.5 13.5v-2a7.5 7.5 0 0 1 15 0v2M9.8 11.6v.8M14.2 11.6v.8M9.8 15c1.3 1 3.1 1 4.4 0M19.5 14.5c0 3-2 5-5 5.5"/>'),
    video: I('<rect x="3.5" y="6" width="12" height="12" rx="1.5"/><path d="M15.5 10.5l5-3v9l-5-3z"/>'),
    site: I('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    out: I('<path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>'),
    forms: I('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/><rect x="9" y="15.5" width="6" height="2.5"/>'),
    circle: I('<circle cx="12" cy="12" r="8"/><path d="M12 8c-1.5-2-4-1-4 1 0 2.5 4 4 4 4s4-1.5 4-4c0-2-2.5-3-4-1z"/>'),
    more: I('<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>'),
  };
  const on = {
    today: (p) => p === "/desk/" || p === "/desk/index.html",
    clients: (p) => p.startsWith("/desk/clients"),
    messages: (p) => p.startsWith("/desk/messages"),
    tasks: (p) => p.startsWith("/desk/tasks"),
    assets: (p) => p.startsWith("/desk/assets"),
    pbrands: (p) => p.startsWith("/desk/portfolio"),
    brand: (p) => p.startsWith("/desk/brands") || /brand-kit|\/Website\/brand|\/calendar\/brand/.test(p),
    calendar: (p) => p === "/calendar/" || p === "/calendar/index.html",
    academy: (p) => p.startsWith("/desk/academy"),
    captions: () => SOC === "captions", stories: () => SOC === "stories", results: () => SOC === "results",
    pages: (p) => SOC === "pages" || /^\/calendar\/(links|rewards|strategy)/.test(p), byhand: (p) => p.startsWith("/calendar/post-it"),
    canvas: (p) => p.startsWith("/desk/canvas") || TOOL === "design",
    catalog: (p) => p.startsWith("/desk/catalog") || p.startsWith("/calendar/catalog") || TOOL === "layout",
    templates: (p) => p.startsWith("/desk/templates"),
    web: (p) => /^\/desk\/builder/.test(p) || TOOL === "web",
    team: (p) => p.startsWith("/desk/team"),
    circle: (p) => p.startsWith("/desk/circle"),
    forms: (p) => p.startsWith("/desk/forms"),
    invoices: (p) => p.startsWith("/desk/invoices") || p.startsWith("/desk/agreement"),
    portfolio: (p) => /^\/(admin|project-edit)/.test(p),
    type: (p) => p.includes("typography-tool") || TOOL === "type", mold: (p) => p.includes("mold-box-studio") || TOOL === "mold", mockups: (p) => p.startsWith("/mockups") || p.startsWith("/desk/mockups") || TOOL === "mockup", stand: (p) => p.startsWith("/desk/stand"), voice: (p) => p.startsWith("/desk/voice"), cres: (p) => p.startsWith("/desk/cres"), printshop: (p) => p.startsWith("/desk/printshop"), pricejob: (p) => p.startsWith("/desk/inventory") && /[?&]price=1/.test(location.search), inventory: (p) => p.startsWith("/desk/inventory") && !/[?&]price=1/.test(location.search), widgets: (p) => p.startsWith("/desk/widgets"), vtuber: (p) => p.startsWith("/desk/vtuber") || TOOL === "vtuber", video: (p) => p.startsWith("/desk/video") || p.startsWith("/calendar/video"),
  };
  // Grouped like the work: clients, social, portfolio, tools.
  // Grouped like the work; the longer groups fold into dropdowns (open by themselves on their own pages).
  const GROUPS = [
    [["today", "Today", "/desk/"], ["clients", "Clients", "/desk/clients.html"], ["messages", "Messages", "/desk/messages.html"], ["tasks", "Task board", "/desk/tasks.html"]],
    { k: "brands", n: "Brands", ic: "brand", items: [["brand", "Brand kits", "/desk/brands.html"], ["assets", "Asset library", "/desk/assets.html"], ["pbrands", "Portfolio brands", "/desk/portfolio.html"]] },
    { k: "social", n: "Social", ic: "calendar", items: [["calendar", "Content calendar", "/calendar/"], ["captions", "Captions", "/desk/social.html?t=captions"], ["stories", "Stories and highlights", "/desk/social.html?t=stories"], ["results", "Best posts and reports", "/desk/social.html?t=results"], ["pages", "Link pages and rewards", "/desk/social.html?t=pages"], ["byhand", "Post by hand", "/calendar/post-it.html"], ["video", "Videos", "/calendar/video.html"], ["academy", "Video academy", "/desk/academy.html"]] },
    { k: "make", n: "Create", ic: "canvas", items: [["templates", "Workshop", "/desk/templates.html"], ["canvas", "Design", "/desk/tool.html?t=design"], ["catalog", "Layout", "/desk/tool.html?t=layout"], ["mockups", "Mockups", "/desk/tool.html?t=mockup"], ["type", "Typography", "/desk/tool.html?t=type"], ["mold", "Mold Box", "/desk/tool.html?t=mold"], ["stand", "Brand stands", "/desk/stand.html"], ["voice", "Voice", "/desk/voice.html"], ["vtuber", "VTuber", "/desk/vtuber.html"]] },
    { k: "web", n: "Websites", ic: "web", items: [["web", "Web pages", "/desk/tool.html?t=web"], ["portfolio", "Portfolio", "/admin.html"], ["forms", "Forms", "/desk/forms.html"]] },
    { k: "tools", n: "Business", ic: "tools", items: [["invoices", "Documents", "/desk/invoices.html"], ["pricejob", "Price a job", "/desk/inventory.html?price=1"], ["printshop", "Print shop", "/desk/printshop.html"], ["inventory", "Inventory", "/desk/inventory.html"], ["team", "Team", "/desk/team.html"], ["circle", "Butterfly Circle", "/desk/circle.html"], ["cres", "Cres", "/desk/cres.html"], ["widgets", "iPhone widgets", "/desk/widgets.html"]] },
  ];
  /* Each person arranges the part of the menu below the line: which group a shortcut sits in, its order, and which ones are hidden.
     Hidden ones are only put away: Customize menu brings them back. Kept on this device and, by person, in settings/menu-… */
  const FLY = GROUPS.filter((g) => !Array.isArray(g)), ITEM = new Map(FLY.flatMap((g) => g.items.map((x) => [x[0], x]))), HOME = new Map(FLY.flatMap((g) => g.items.map((x) => [x[0], g.k])));
  // Before the making tools were joined under Create they sat in Social and Tools. A menu saved back then: the ones still where they came from move over, the ones someone placed elsewhere stay.
  const joined = (m) => { if (!m || !m.groups || m.v >= 2) return m; const g = { ...m.groups }, was = { templates: "social", canvas: "social", catalog: "social", mockups: "tools", type: "tools", mold: "tools" }, go = Object.keys(was).filter((k) => (g[was[k]] || []).includes(k)); for (const x of ["social", "tools"]) g[x] = (g[x] || []).filter((k) => !go.includes(k)); g.make = [...(g.make || []), ...go]; return { ...m, groups: g }; };
  const tidy = (m0) => { const m = joined(m0); const seen = new Set(), take = (L) => (Array.isArray(L) ? L : []).filter((k) => ITEM.has(k) && !seen.has(k) && seen.add(k)), src = (m && m.groups) || {}, out = { groups: {}, hidden: take(m && m.hidden) }; for (const g of FLY) out.groups[g.k] = take(src[g.k]); for (const [k, g] of HOME) if (!seen.has(k)) out.groups[g].push(k); return out; };
  let kept = null; try { kept = JSON.parse(localStorage.getItem("cb-menu") || "null"); } catch (e) {} let menu = tidy(kept);
  const TABS = [["today", "Today", "/desk/"], ["clients", "Clients", "/desk/clients.html"], ["calendar", "Social", "/calendar/"], ["messages", "Messages", "/desk/messages.html"]];
  const moreGroups = () => FLY.map((g) => [g.n, menu.groups[g.k].filter((k) => k !== "calendar").map((k) => ITEM.get(k))]).filter(([, L]) => L.length);
  const socialOn = (p) => on.calendar(p) || on.video(p) || ["captions", "stories", "results", "pages", "byhand"].some((k) => on[k] && on[k](p));
  const link = ([k, n, h], cls = "") => `<a class="${cls}" href="${h}" data-k="${k}" data-tip="${n}" aria-label="${n}"${on[k](P) ? ' aria-current="page"' : ""}>${IC[k]}<span>${n}</span></a>`;

  const css = `
#cb-side,#cb-tabs,#cb-sheet{font:600 14px/1.2 Inter,"Avenir Next","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;color:#f4ece2}
#cb-side *,#cb-tabs *,#cb-sheet *{box-sizing:border-box;margin:0}
#cb-side a,#cb-tabs a,#cb-sheet a,#cb-tabs button{color:inherit;text-decoration:none}
#cb-side svg,#cb-tabs svg,#cb-sheet svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#cb-side{position:fixed;left:0;top:0;bottom:0;width:72px;transition:width .18s ease;z-index:2147483000;background:#14100f;display:flex;flex-direction:column;padding:18px 12px;gap:6px;overflow-y:auto;box-shadow:2px 0 0 #ba132f}
#cb-side .home{display:flex;align-items:center;gap:10px;padding:4px 10px 14px}
#cb-side .home img{width:30px;height:auto}#cb-side .home b{font:400 17px/1 "Archivo Black",Impact,sans-serif;letter-spacing:-.02em;text-transform:uppercase}
#cb-side .cb-tools .cb-ti{display:none;gap:2px}#cb-side .cb-tools.open .cb-ti{display:grid}#cb-side .cb-chev{margin-left:auto;transition:transform .15s;flex:none}#cb-side .cb-tools.open .cb-chev{transform:rotate(90deg)}html.cb-nav:not(.cb-wide) #cb-side .cb-chev{display:none}html.cb-nav:not(.cb-wide) #cb-side .cb-tools.open .cb-tt{background:rgba(244,236,226,.08)}
html.cb-wide #cb-side .cb-ti a{padding-left:22px}html.cb-wide #cb-side .cb-ti a svg{width:18px;height:18px}#cb-side .cb-tools{padding:2px 0}#cb-side .grp.cb-tools+.grp.cb-tools{border-top:0}
#cb-side .cb-fly{padding:2px 0}#cb-side .grp.cb-fly+.grp.cb-fly{border-top:0}
#cb-side .cb-fb{all:unset;box-sizing:border-box;position:relative;cursor:pointer;display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border-radius:10px;color:rgba(244,236,226,.78)}
#cb-side .cb-fb:hover,#cb-side .cb-fb:focus-visible,#cb-side .cb-fb[aria-expanded=true]{background:rgba(244,236,226,.1);color:#fff}#cb-side .cb-fb.on{background:#f9c4d6;color:#14100f}#cb-side .cb-fb.on:focus-visible{outline:3px solid #fff;outline-offset:-5px;box-shadow:0 0 0 2px #14100f inset}
#cb-side .cb-fb .tri{position:absolute;right:5px;bottom:5px;width:0;height:0;border-left:6px solid transparent;border-bottom:6px solid currentColor;opacity:.75}
/* open sidebar: a ">" arrow, centered on the right, instead of the corner triangle */
html.cb-wide #cb-side .cb-fb .tri{right:14px;bottom:auto;top:50%;width:7px;height:7px;border:0;border-top:2px solid currentColor;border-right:2px solid currentColor;transform:translateY(-50%) rotate(45deg);opacity:.6;transition:opacity .15s}html.cb-wide #cb-side .cb-fb:hover .tri,html.cb-wide #cb-side .cb-fb[aria-expanded=true] .tri{opacity:1}
html.cb-nav:not(.cb-wide) #cb-side .cb-fb{justify-content:center;padding:11px 0}html.cb-nav:not(.cb-wide) #cb-side .cb-fb>span{display:none}
.cb-fm{position:fixed;z-index:2147483003;min-width:210px;background:#1f1a19;border:1px solid rgba(244,236,226,.18);border-radius:12px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.45);display:grid;gap:2px}.cb-fm[hidden]{display:none}
.cb-fm b{font:700 11px "Space Mono",monospace;text-transform:uppercase;letter-spacing:.08em;color:rgba(244,236,226,.55);padding:6px 10px 4px}
#cb-side .cb-fm a{justify-content:flex-start!important;padding:10px 12px!important}#cb-side .cb-fm a>span{display:inline!important}
#cb-side .cb-flys{display:grid;gap:6px;border-top:1px solid rgba(244,236,226,.12);padding-top:6px}
#cb-side .cb-up{margin-top:-10px;padding-bottom:4px}#cb-side .cb-up:empty{display:none}#cb-side .cb-up .grp,#cb-side .cb-flys .grp{padding:0}#cb-side .cb-tune,#cb-sheet .cb-tune{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border-radius:10px;color:rgba(244,236,226,.6)}#cb-side .cb-fm .cb-tune{border-top:1px solid rgba(244,236,226,.14);border-radius:0 0 8px 8px;margin-top:4px}#cb-side .cb-tune:hover,#cb-side .cb-tune:focus-visible{background:rgba(244,236,226,.1);color:#fff}#cb-sheet .cb-tune{gap:18px;padding:15px 16px;font-size:17px;font-weight:500;color:#5b5049}#cb-sheet .cb-tune svg{width:24px;height:24px}html.cb-nav:not(.cb-wide) #cb-side .cb-flys>.cb-tune>span{display:none}html.cb-nav:not(.cb-wide) #cb-side .cb-flys>.cb-tune{justify-content:center}
.cb-arr{border:0;border-radius:16px;padding:0;width:min(460px,calc(100vw - 24px));max-height:min(760px,calc(100dvh - 24px));margin:auto;background:#fff;color:#14100f;font:500 14px/1.4 Inter,system-ui,sans-serif;box-shadow:0 24px 70px rgba(0,0,0,.35)}.cb-arr::backdrop{background:rgba(0,0,0,.45)}.cb-arr *{box-sizing:border-box}
.cb-arr header{display:flex;align-items:center;justify-content:space-between;padding:18px 20px 0}.cb-arr h2{margin:0;font:700 19px/1.2 Inter,system-ui,sans-serif;text-transform:none;letter-spacing:0;color:inherit}.cb-arr .x{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;font-size:24px;border-radius:8px}.cb-arr p{margin:6px 20px 4px;color:#5b5049}
.cb-arr section{padding:10px 14px;border-radius:12px}.cb-arr section.in{background:#f9c4d655}.cb-arr h3{margin:0 6px 6px;font:700 12.5px Inter,system-ui,sans-serif;text-transform:none;letter-spacing:0;color:#5b5049}.cb-arr section[data-g=hidden] .r{background:#f6f3f0}
.cb-arr .r{display:flex;align-items:center;gap:10px;padding:5px 6px 5px 10px;border:1px solid #e6dfd8;border-radius:10px;margin-bottom:6px;background:#fff;cursor:grab;position:relative}.cb-arr .r.go{opacity:.45}.cb-arr .r.up::before,.cb-arr .r.dn::before{content:"";position:absolute;left:0;right:0;height:3px;border-radius:3px;background:#ba132f}.cb-arr .r.up::before{top:-5px}.cb-arr .r.dn::before{bottom:-5px}.cb-arr .r>span{flex:1;min-width:0;font-weight:600}
.cb-arr svg{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cb-arr .gr{width:8px;height:14px;flex:none;background:radial-gradient(circle,#a39890 1.2px,transparent 1.5px) 0 0/4px 5px}.cb-arr .r button{all:unset;cursor:pointer;width:32px;height:36px;display:grid;place-items:center;border-radius:8px}.cb-arr .r button:hover{background:#f4ece2}.cb-arr .r button:disabled{opacity:.25;cursor:default}.cb-arr select{font:600 13px Inter,system-ui,sans-serif;height:36px;border:1px solid #d8cec6;border-radius:8px;padding:0 26px 0 10px;background-color:#fff;color:inherit;width:auto}
.cb-arr .e{border:1px dashed #d8cec6;border-radius:10px;padding:11px 12px;color:#7d726b;font-size:13px}.cb-arr footer{position:sticky;bottom:0;background:#fff;border-top:1px solid #eee5dc;display:flex;align-items:center;gap:10px;padding:12px 20px}.cb-arr footer span{flex:1;font-size:12.5px;color:#5b5049;text-align:right}@media(max-width:520px){.cb-arr section{padding:10px 10px}.cb-arr .gr{display:none}.cb-arr .r{gap:8px;padding-right:5px}.cb-arr .r button{min-width:0;width:30px;padding:0}.cb-arr .r select{padding:0 22px 0 8px;background-position:right 5px center;width:106px}}.cb-arr .rs{all:unset;cursor:pointer;font-weight:600;text-decoration:underline;font-size:13px}.cb-arr .ok{all:unset;cursor:pointer;background:#14100f;color:#fff;font-weight:700;border-radius:10px;padding:10px 18px}.cb-arr :focus-visible{outline:2px solid #2f6fed!important;outline-offset:2px}
#cb-side .grp{display:grid;gap:2px;padding:8px 0;border-top:1px solid rgba(244,236,226,.12)}#cb-side .grp:first-of-type{border-top:0}
#cb-side a{display:flex;align-items:center;justify-content:flex-start;text-align:left;width:100%;gap:12px;padding:10px 12px;border-radius:10px;color:rgba(244,236,226,.78)}
#cb-side a:hover,#cb-side a:focus-visible{background:rgba(244,236,226,.1);color:#fff;outline:none}
#cb-side a[aria-current=page]{background:#f9c4d6;color:#14100f}
#cb-side .foot{margin-top:auto;border-top:1px solid rgba(244,236,226,.12);padding-top:8px;display:grid!important;justify-items:stretch;text-align:left;gap:2px}
#cb-side .foot a,#cb-side .foot .tog{box-sizing:border-box!important;width:100%!important;justify-content:flex-start!important;text-align:left!important;margin:0!important}
html.cb-nav:not(.cb-wide) #cb-side .foot a,html.cb-nav:not(.cb-wide) #cb-side .foot .tog{justify-content:center!important}
/* storage: how full the free 500 MB database is */
.cb-badge{position:absolute;top:4px;left:38px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ba132f;color:#fff;font:700 11px/18px Inter,system-ui,sans-serif;font-style:normal;text-align:center;pointer-events:none}html.cb-wide #cb-side .cb-badge{left:auto;right:10px;top:50%;margin-top:-9px}#cb-sheet .cb-badge{position:static;margin-left:auto}#cb-side a{position:relative}
.cb-st{display:grid;gap:6px;padding:10px 12px 12px;color:rgba(244,236,226,.78);font-size:12.5px;font-weight:500}
.cb-st .t{display:flex;justify-content:space-between;gap:8px}.cb-st b{font-weight:700;color:#f4ece2}
.cb-st .cb-sb{position:relative;height:6px;border-radius:6px;background:rgba(244,236,226,.16);overflow:hidden}.cb-st .cb-sb i{display:block;height:100%;width:0;border-radius:6px;background:#6fcf97}
.cb-st .cb-sb::after{content:"";position:absolute;top:0;bottom:0;left:var(--stop,90%);width:2px;background:#ff6b81;opacity:.8}.cb-st.warn .cb-sb i{background:#f2b84b}.cb-st.full .cb-sb i{background:#ff6b81}.cb-st[hidden]{display:none}
/* collapsed sidebar: a ring with the percentage in the middle */
.cb-st .ring{display:none;position:relative;width:38px;height:38px;margin:0 auto!important}.cb-st .ring svg{width:38px!important;height:38px!important;transform:rotate(-90deg);stroke-width:4!important}
.cb-st .ring .tr{stroke:rgba(244,236,226,.16)}.cb-st .ring .fl{stroke:#6fcf97;transition:stroke-dashoffset .4s ease}.cb-st.warn .ring .fl{stroke:#f2b84b}.cb-st.full .ring .fl{stroke:#ff6b81}
.cb-st .ring em{position:absolute;inset:0;display:grid;place-items:center;font:700 10px/1 Inter,system-ui,sans-serif;font-style:normal;color:#f4ece2}
html.cb-nav:not(.cb-wide) #cb-side .cb-st{padding:8px 0}html.cb-nav:not(.cb-wide) #cb-side .cb-st .t,html.cb-nav:not(.cb-wide) #cb-side .cb-st .cb-sb{display:none}html.cb-nav:not(.cb-wide) #cb-side .cb-st .ring{display:block}
#cb-sheet .cb-st{color:#5b5049;padding:12px 16px 4px}#cb-sheet .cb-st b{color:#14100f}#cb-sheet .cb-st .cb-sb{background:#efe6dc}
/* TerraMaster: the studio's own server, up or down and space left */
.cb-nas{display:grid;gap:6px;padding:2px 12px 12px;color:rgba(244,236,226,.78);font-size:12.5px;font-weight:500}.cb-nas[hidden]{display:none}
.cb-nas .t{display:flex;justify-content:space-between;gap:8px}.cb-nas .t span{display:flex;align-items:center;gap:6px}.cb-nas b{font-weight:700;color:#f4ece2}
.cb-nas .dot{width:8px;height:8px;border-radius:50%;background:#8a8079;flex:none}.cb-nas.live .dot{background:#6fcf97}.cb-nas.slow .dot{background:#f2b84b}.cb-nas.down .dot{background:#ff6b81}
.cb-nas .cb-sb{position:relative;height:6px;border-radius:6px;background:rgba(244,236,226,.16);overflow:hidden}.cb-nas .cb-sb i{display:block;height:100%;width:0;border-radius:6px;background:#6fcf97}.cb-nas.down .cb-sb i{background:#8a8079}
.cb-nas .s{font-size:11.5px;color:rgba(244,236,226,.6)}.cb-nas.down .s{color:#ff9aa8}
html.cb-nav:not(.cb-wide) #cb-side .cb-nas{padding:4px 0 10px;justify-items:center}html.cb-nav:not(.cb-wide) #cb-side .cb-nas .cb-sb,html.cb-nav:not(.cb-wide) #cb-side .cb-nas .s,html.cb-nav:not(.cb-wide) #cb-side .cb-nas .t b{display:none}html.cb-nav:not(.cb-wide) #cb-side .cb-nas .t{justify-content:center;width:38px}html.cb-nav:not(.cb-wide) #cb-side .cb-nas .t span{font-size:0;gap:0;justify-content:center}html.cb-nav:not(.cb-wide) #cb-side .cb-nas .dot{width:10px;height:10px}
#cb-sheet .cb-nas{color:#5b5049;padding:4px 16px 12px}#cb-sheet .cb-nas b{color:#14100f}#cb-sheet .cb-nas .cb-sb{background:#efe6dc}#cb-sheet .cb-nas .s{color:#8a7f77}
#cb-tabs,#cb-sheet,#cb-scrim{display:none}
html.cb-nav body{padding-left:72px!important;transition:padding-left .18s ease}html.cb-nav.cb-wide body{padding-left:220px!important}html.cb-nav{--cb-side:72px}html.cb-nav.cb-wide{--cb-side:220px}html.cb-wide #cb-side{width:220px}
html.cb-nav:not(.cb-wide) #cb-side a>span,html.cb-nav:not(.cb-wide) #cb-side .home b{display:none}
html.cb-nav:not(.cb-wide) #cb-side a{justify-content:center;padding:11px 0}html.cb-nav:not(.cb-wide) #cb-side .home{justify-content:center;padding:4px 0 12px}
#cb-side .tog{all:unset;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:12px;padding:10px 12px;border-radius:10px;color:rgba(244,236,226,.6)}
html.cb-wide #cb-side .tog{justify-content:flex-start}#cb-side .tog:hover,#cb-side .tog:focus-visible{background:rgba(244,236,226,.1);color:#fff}
html.cb-nav:not(.cb-wide) #cb-side .tog span{display:none}html.cb-wide #cb-side .tog svg{transform:scaleX(-1)}
#cb-side a[data-tip]{position:relative}html.cb-nav:not(.cb-wide) #cb-side{overflow:visible}html.cb-nav:not(.cb-wide) #cb-side a[data-tip]:hover::after,html.cb-nav:not(.cb-wide) #cb-side a[data-tip]:focus-visible::after{content:attr(data-tip);position:absolute;left:calc(100% + 10px);top:50%;transform:translateY(-50%);background:#14100f;color:#fff;padding:6px 10px;border-radius:8px;white-space:nowrap;font-size:13px;box-shadow:0 4px 14px rgba(0,0,0,.3);pointer-events:none}
@media (max-width:899px){
 #cb-side{display:none}html.cb-nav body,html.cb-nav.cb-wide body{padding-left:0!important;padding-bottom:calc(84px + env(safe-area-inset-bottom))!important}
 html.cb-modal #cb-tabs{display:none!important}
 #cb-tabs{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#14100f;padding:8px 4px max(20px,calc(8px + env(safe-area-inset-bottom)));box-shadow:0 -2px 0 #ba132f}
 html.cb-kb #cb-tabs{display:none!important}html.cb-nav,html.cb-nav body{overscroll-behavior:none}
 /* app feel: the page scrolls inside body, so pulling past the edges never drags the tab bar along */
 html.cb-app{position:fixed;inset:0;overflow:hidden;height:100%}html.cb-app body{position:absolute;inset:0;margin:0;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
 #cb-tabs a,#cb-tabs button{all:unset;cursor:pointer;display:grid;justify-items:center;gap:4px;padding:6px 2px;font:600 11.5px/1.1 Inter,system-ui,sans-serif;color:rgba(244,236,226,.66);text-align:center;border-radius:12px}
 #cb-tabs svg{width:24px;height:24px}#cb-tabs a{position:relative}#cb-tabs .cb-badge{top:0;left:calc(50% + 4px)}
 #cb-tabs [aria-current=page],#cb-tabs .on{color:#fff}#cb-tabs [aria-current=page] svg,#cb-tabs .on svg{stroke:#f9c4d6}
 #cb-tabs :focus-visible{outline:2px solid #f9c4d6}
 #cb-scrim{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.45)}#cb-scrim.open{display:block}
 #cb-sheet{position:fixed;left:0;right:0;bottom:0;z-index:2147483002;background:#fff;color:#14100f;border-radius:22px 22px 0 0;padding:10px 10px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.25);max-height:85vh;overflow-y:auto}
 #cb-sheet.open{display:block}
 #cb-sheet .grab{width:44px;height:5px;border-radius:5px;background:#d9d4cf;margin:2px auto 10px}
 #cb-sheet a{justify-content:flex-start;text-align:left;display:flex;align-items:center;gap:18px;padding:15px 16px;border-radius:12px;font-size:17px;font-weight:500;color:#14100f}
 #cb-sheet a svg{width:24px;height:24px}#cb-sheet a[aria-current=page]{background:#f9c4d6}
 #cb-sheet a:hover,#cb-sheet a:focus-visible{background:#f4ece2;outline:none}
 #cb-sheet h3{font:700 11px/1 "Space Mono",ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:#6b5f57;padding:16px 16px 6px}#cb-sheet section+section{border-top:1px solid #eee5dc;margin-top:6px}
 #cb-sheet hr{border:0;border-top:1px solid #eee5dc;margin:6px 10px}
}
@media print{#cb-side,#cb-tabs,#cb-sheet,#cb-scrim{display:none!important}html.cb-nav body{padding:0!important}}`;
  const st = document.createElement("style"); st.textContent = css;
  const side = document.createElement("nav"); side.id = "cb-side"; side.setAttribute("aria-label", "Studio");
  side.innerHTML = `<a class="home" href="/desk/" aria-label="Studio home"><img src="/assets/mark_embossed.png" alt=""><b>Studio</b></a>
    <div class="grp">${GROUPS[0].map((x) => link(x)).join("")}</div><div class="cb-up"></div><div class="cb-flys"></div>
    <div class="foot"><div class="cb-st" hidden title="Storage"><span class="ring" aria-hidden="true"><svg viewBox="0 0 38 38"><circle class="tr" cx="19" cy="19" r="15"/><circle class="fl" cx="19" cy="19" r="15" stroke-dasharray="94.25" stroke-dashoffset="94.25"/></svg><em></em></span><div class="t"><span>Storage</span><b class="v"></b></div><div class="cb-sb"><i></i></div></div><div class="cb-nas" data-tip="TerraMaster" hidden><div class="t"><span><i class="dot"></i>TerraMaster</span><b class="v"></b></div><div class="cb-sb"><i></i></div><div class="s"></div></div><a href="/" target="_blank" rel="noopener" data-tip="Public site" aria-label="Public site">${IC.site}<span>Public site</span></a><a href="/signout" data-tip="Sign out" aria-label="Sign out">${IC.out}<span>Sign out</span></a>
    <button class="tog" type="button" aria-label="Show page names" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span>Collapse</span></button></div>`;
  const tabs = document.createElement("nav"); tabs.id = "cb-tabs"; tabs.setAttribute("aria-label", "Studio");
  const moreOn = moreGroups().some(([, L]) => L.some(([k]) => on[k](P)));
  tabs.innerHTML = TABS.map(([k, n, h]) => `<a data-k="${k}" href="${h}"${(k === "calendar" ? socialOn(P) : on[k](P)) ? ' aria-current="page"' : ""}>${IC[k]}<span>${n}</span></a>`).join("")
    + `<button type="button" aria-haspopup="dialog" aria-expanded="false"${moreOn ? ' class="on"' : ""}>${IC.more}<span>More</span></button>`;
  const scrim = document.createElement("div"); scrim.id = "cb-scrim";
  const sheet = document.createElement("div"); sheet.id = "cb-sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "More");
  sheet.innerHTML = `<div class="grab" aria-hidden="true"></div><div class="cb-ml"></div><hr>
    <a href="/" target="_blank" rel="noopener">${IC.site}<span>Public site</span></a><a href="/signout">${IC.out}<span>Sign out</span></a><div class="cb-st" hidden><div class="t"><span>Storage</span><b class="v"></b></div><div class="cb-sb"><i></i></div></div><div class="cb-nas" hidden><div class="t"><span><i class="dot"></i>TerraMaster</span><b class="v"></b></div><div class="cb-sb"><i></i></div><div class="s"></div></div>`;
  const moreBtn = tabs.querySelector("button");
  const setSheet = (o, quiet) => { if (quiet && !sheet.classList.contains("open")) return; sheet.classList.toggle("open", o); scrim.classList.toggle("open", o); moreBtn.setAttribute("aria-expanded", String(o)); if (o) sheet.querySelector("a").focus(); };
  moreBtn.onclick = () => setSheet(!sheet.classList.contains("open"));
  scrim.onclick = () => setSheet(false);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet.classList.contains("open")) { setSheet(false); moreBtn.focus(); } });
  // swipe the sheet down to close
  let y0 = null; sheet.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener("touchend", (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 60) setSheet(false); y0 = null; });
  // collapsed (icons only) unless you expanded it last time
  let wide = false; try { wide = localStorage.getItem("cb-side-wide") === "1"; } catch (e) {}
  const tog = side.querySelector(".tog");
  const setWide = (v) => { wide = v; document.documentElement.classList.toggle("cb-wide", v); tog.setAttribute("aria-expanded", String(v)); tog.setAttribute("aria-label", v ? "Collapse sidebar" : "Show page names"); try { localStorage.setItem("cb-side-wide", v ? "1" : "0"); } catch (e) {} };
  tog.onclick = () => setWide(!wide);
  const TUNE = I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>');
  function drawMenu() {
    // Brands sits above the line with the everyday pages; the other groups are below it.
    const flys = (list) => list.map((g) => { const L = menu.groups[g.k].map((k) => ITEM.get(k)); if (!L.length) return ""; const cur = L.find(([k]) => on[k](P));
      return `<div class="grp cb-fly" data-g="${g.k}"><button type="button" class="cb-fb${cur ? " on" : ""}" aria-haspopup="menu" aria-expanded="false" data-tip="${g.n}" aria-label="${g.n}: ${L.map((x) => x[1]).join(", ")}">${IC[cur ? cur[0] : L.some((x) => x[0] === g.ic) || g.ic === "tools" ? g.ic : L[0][0]]}<span>${cur ? cur[1] : g.n}</span><i class="tri" aria-hidden="true"></i></button><div class="cb-fm" role="menu" aria-label="${g.n}" hidden><b>${g.n}</b>${L.map((x) => link(x)).join("")}<button type="button" class="cb-tune" role="menuitem">${TUNE}<span>Customize menu</span></button></div></div>`; }).join("");
    const up = side.querySelector(".cb-up"), low = side.querySelector(".cb-flys"); up.innerHTML = flys(FLY.filter((g) => g.k === "brands"));
    low.innerHTML = flys(FLY.filter((g) => g.k !== "brands"))
      || `<button type="button" class="cb-tune" data-tip="Customize menu" aria-label="Customize menu">${TUNE}<span>Customize menu</span></button>`;
    sheet.querySelector(".cb-ml").innerHTML = moreGroups().map(([n, L]) => `<section aria-label="${n}"><h3>${n}</h3>${L.map((x) => link(x)).join("")}</section>`).join("") + `<button type="button" class="cb-tune">${TUNE}<span>Customize menu</span></button>`;
    wireFly(); [side, sheet].forEach((r) => r.querySelectorAll(".cb-tune").forEach((b) => b.onclick = (e) => { e.stopPropagation(); closeFly(); setSheet(false, true); arrange(); }));
  }
  const closeFly = () => side.querySelectorAll(".cb-fm").forEach((m) => { m.hidden = true; m.previousElementSibling.setAttribute("aria-expanded", "false"); });
  const wireFly = () => side.querySelectorAll(".cb-fb").forEach((b) => b.onclick = (e) => { e.stopPropagation(); const m = b.nextElementSibling, was = !m.hidden; closeFly(); if (was) return;
    const r = b.getBoundingClientRect(), sr = side.getBoundingClientRect(); m.hidden = false; m.style.left = sr.right + 8 + "px"; m.style.top = Math.max(8, Math.min(r.top - 6, innerHeight - m.offsetHeight - 8)) + "px"; b.setAttribute("aria-expanded", "true"); const f = m.querySelector("a"); if (f && e.detail === 0) f.focus(); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".cb-fm")) closeFly(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const o = side.querySelector(".cb-fm:not([hidden])"); closeFly(); if (o) o.previousElementSibling.focus(); } });
  side.addEventListener("scroll", closeFly);
  drawMenu();
  /* the person's own arrangement, the same on every device they sign in on */
  let menuId = kept && kept.id || ""; const menuDoc = async () => { if (menuId) return menuId; const m = await (await fetch("/calendar/api/me", { credentials: "same-origin" })).json(); if (!m.email) return ""; const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(m.email).trim().toLowerCase())); return menuId = "menu-" + [...new Uint8Array(h)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join(""); };
  const keepHere = (at) => { kept = { ...menu, v: 2, id: menuId, at }; try { localStorage.setItem("cb-menu", JSON.stringify(kept)); } catch (e) {} };
  (async () => { try { if (sessionStorage.getItem("cb-menu-read")) return; const had = menuId; menuId = ""; const id = await menuDoc(); if (!id) { menuId = had; return; } const d = await (await fetch("/calendar/api/docs?col=settings", { credentials: "same-origin" })).json(), r = ((d.docs || []).find((x) => x.path === "settings/" + id) || {}).data; sessionStorage.setItem("cb-menu-read", "1");
    if (r && (had !== id || String(r.updated || "") > String((kept || {}).at || ""))) { menu = tidy(r); keepHere(r.updated || ""); drawMenu(); } else if (!r && had && had !== id) { menu = tidy(null); keepHere(""); drawMenu(); } else if (had === id && (kept || {}).at && String(kept.at) > String((r || {}).updated || "")) saveMenu(() => {}); /* the page was left before the last change was sent */ } catch (e) {} })();
  let menuT; function saveMenu(say) { const at = new Date().toISOString(); keepHere(at); drawMenu(); clearTimeout(menuT); menuT = setTimeout(async () => { try { const id = await menuDoc(); if (!id) throw 0; keepHere(at); const r = await fetch("/calendar/api/docs/settings/" + id, { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ groups: menu.groups, hidden: menu.hidden, v: 2, updated: at }) }); if (!r.ok) throw 0; say("Saved for you on every device."); } catch (e) { say("Saved on this device only."); } }, 500); }
  function arrange() { const d = document.createElement("dialog"); d.className = "cb-arr"; d.setAttribute("aria-label", "Customize menu"); document.body.append(d); let from = null; const at = document.activeElement;
    const LISTS = [...FLY.map((g) => [g.k, g.n]), ["hidden", "Hidden"]], listOf = (g) => (g === "hidden" ? menu.hidden : menu.groups[g]), say = (t) => { const m = d.querySelector("[role=status]"); if (m) m.textContent = t; };
    const move = (k, g, i) => { for (const [x] of LISTS) { const L = listOf(x), j = L.indexOf(k); if (j > -1) { L.splice(j, 1); if (x === g && j < i) i--; } } const L = listOf(g); L.splice(i == null ? L.length : Math.max(0, Math.min(i, L.length)), 0, k); };
    const paint = (focus) => { d.innerHTML = `<header><h2>Customize menu</h2><button type="button" class="x" aria-label="Close">×</button></header><p>Drag a shortcut to move it, or use the arrows and the list beside it. Only your menu changes.</p>${LISTS.map(([g, n]) => `<section data-g="${g}"><h3>${n}</h3>${listOf(g).map((k, i, L) => `<div class="r" draggable="true" data-k="${k}"><i class="gr" aria-hidden="true"></i>${IC[k]}<span>${ITEM.get(k)[1]}</span><button type="button" data-m="-1" aria-label="Move ${ITEM.get(k)[1]} up"${i ? "" : " disabled"}>${I('<path d="M6 15l6-6 6 6"/>')}</button><button type="button" data-m="1" aria-label="Move ${ITEM.get(k)[1]} down"${i < L.length - 1 ? "" : " disabled"}>${I('<path d="M6 9l6 6 6-6"/>')}</button><select aria-label="Where ${ITEM.get(k)[1]} shows">${LISTS.map(([x, m]) => `<option value="${x}"${x === g ? " selected" : ""}>${m}</option>`).join("")}</select></div>`).join("") || `<div class="e">${g === "hidden" ? "Nothing hidden. Drop a shortcut here to put it away." : "Empty, so this group doesn’t show."}</div>`}</section>`).join("")}<footer><button type="button" class="rs">Put back the original menu</button><span role="status"></span><button type="button" class="ok">Done</button></footer>`;
      if (focus) { const b = d.querySelector(focus); if (b && !b.disabled) b.focus(); else if (b) b.parentElement.querySelector("select").focus(); } };
    paint(); d.showModal(); d.addEventListener("close", () => { d.remove(); if (at && at.isConnected) at.focus(); });
    d.onclick = (e) => { if (e.target === d || e.target.closest(".x,.ok")) return d.close(); if (e.target.closest(".rs")) { menu = tidy(null); paint(); return saveMenu(say); } const b = e.target.closest("[data-m]"); if (!b) return; const k = b.closest(".r").dataset.k, g = b.closest("section").dataset.g, i = listOf(g).indexOf(k), s = +b.dataset.m; move(k, g, s > 0 ? i + 2 : i - 1); paint(`[data-k="${k}"] [data-m="${s}"]`); saveMenu(say); };
    d.onchange = (e) => { const k = e.target.closest(".r").dataset.k; move(k, e.target.value); paint(`[data-k="${k}"] select`); saveMenu(say); };
    d.ondragstart = (e) => { const r = e.target.closest(".r"); if (!r) return; from = r.dataset.k; e.dataTransfer.setData("text/plain", ITEM.get(from)[1]); e.dataTransfer.effectAllowed = "move"; r.classList.add("go"); };
    const clear = () => d.querySelectorAll(".up,.dn,.in").forEach((x) => x.classList.remove("up", "dn", "in")), half = (r, e) => { const b = r.getBoundingClientRect(); return e.clientY > b.top + b.height / 2; };
    d.ondragover = (e) => { const s = from && e.target.closest("section"); if (!s) return; e.preventDefault(); clear(); const r = e.target.closest(".r"); if (r) r.classList.add(half(r, e) ? "dn" : "up"); else s.classList.add("in"); };
    d.ondrop = (e) => { const s = from && e.target.closest("section"); if (!s) return; e.preventDefault(); const r = e.target.closest(".r"), g = s.dataset.g, k = from; from = null; if (r && r.dataset.k === k) return clear(); move(k, g, r ? listOf(g).indexOf(r.dataset.k) + (half(r, e) ? 1 : 0) : null); paint(); saveMenu(say); };
    d.ondragend = () => { from = null; clear(); d.querySelectorAll(".go").forEach((x) => x.classList.remove("go")); }; }
  // notifications: new client messages on your tickets, new requests, feedback and website chats
  { const T0 = document.title.replace(/^\(\d+\)\s*/, ""); let seen; try { seen = new Set(JSON.parse(localStorage.getItem("cb-notif-seen") || "null") || []); } catch (e) { seen = new Set(); } const first = !localStorage.getItem("cb-notif-seen");
    const badge = (n) => { document.querySelectorAll('#cb-side a[data-k="messages"], #cb-sheet a[data-k="messages"], #cb-tabs a[data-k="messages"]').forEach((a) => { let b = a.querySelector(".cb-badge"); if (!n) { if (b) b.remove(); return; } if (!b) { b = document.createElement("i"); b.className = "cb-badge"; a.append(b); } b.textContent = n > 99 ? "99+" : n; }); document.title = (n ? `(${n}) ` : "") + T0; };
    const check = async () => { try { const r = await fetch("/calendar/api/unread", { credentials: "same-origin" }); if (!r.ok) return; const d = await r.json(); badge(d.total);
      const fresh = d.items.filter((x) => !seen.has(x.id)); d.items.forEach((x) => seen.add(x.id)); localStorage.setItem("cb-notif-seen", JSON.stringify([...seen].slice(-300)));
      if (!first && fresh.length && window.Notification && Notification.permission === "granted" && document.hidden) { const r = await navigator.serviceWorker?.getRegistration("/desk/"); const sub = r && await r.pushManager?.getSubscription(); if (!sub) for (const x of fresh.slice(0, 3)) try { const n = new Notification(`${x.client}${x.topic ? " · " + x.topic : ""}`, { body: x.text, tag: x.id, icon: "/desk/icon-192.png" }); n.onclick = () => { focus(); n.close(); if (x.link) location.href = x.link; }; } catch (e) {} }
      if (navigator.setAppBadge) navigator.setAppBadge(d.total).catch(() => {});
      window.dispatchEvent(new CustomEvent("cb-unread", { detail: d })); } catch (e) {} };
    check(); setInterval(() => { if (!document.hidden || (window.Notification && Notification.permission === "granted")) check(); }, 30000); addEventListener("focus", check); }
  // back in the Studio: end any "view as client" session so the calendar and tools open as the designer again
  fetch("/calendar/api/test-as", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => {});
  fetch("/calendar/api/storage", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).then((s) => { if (!s || !s.limit) return;
    const mb = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : Math.round(b / 1e6) + " MB", pct = Math.min(100, s.used / s.limit * 100), stop = s.stopAt ? s.stopAt / s.limit * 100 : 90, m = s.media || {};
    const tip = `${mb(s.used)} of ${mb(s.limit)} used` + (m.images ? ` · photos ${mb(m.images.bytes)}` : "") + (m.videos ? ` · videos ${mb(m.videos.bytes)}` : "") + ` · uploads stop at ${mb(s.stopAt || s.limit * .9)}`;
    document.querySelectorAll(".cb-st").forEach((el) => { el.hidden = false; if (!el.dataset.go) { el.dataset.go = "1"; el.style.cursor = "pointer"; el.setAttribute("role", "link"); el.tabIndex = 0; el.addEventListener("click", () => location.href = "/desk/storage.html"); el.addEventListener("keydown", (e) => { if (e.key === "Enter") location.href = "/desk/storage.html"; }); } el.classList.add(pct < 60 ? "ok" : pct < stop - 5 ? "warn" : "full"); el.title = tip; el.setAttribute("aria-label", "Storage: " + tip);
      el.querySelector(".v").textContent = `${mb(s.used)} / ${mb(s.limit)}`;
      const fl = el.querySelector(".ring .fl"); if (fl) { fl.style.strokeDashoffset = (94.25 * (1 - Math.max(pct, 2) / 100)).toFixed(2); el.querySelector(".ring em").textContent = Math.round(pct) + "%"; }
      el.querySelector(".cb-sb i").style.width = Math.max(2, pct).toFixed(1) + "%"; const sb = el.querySelector(".cb-sb"); if (sb) sb.style.setProperty("--stop", stop + "%"); });
  }).catch(() => {});
  // TerraMaster: Live / Slow / Down from the app's 15-minute check, and how much space is left
  // Asked again when you come back to the page and every few minutes, so an old "Down" never stays on the screen.
  let nasAt = 0; const nasLook = () => { if (document.hidden || Date.now() - nasAt < 20000) return; nasAt = Date.now();
  fetch("/calendar/api/nas", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).then(async (n) => { if (!n || !n.setup || !n.health) return;
    // offline on purpose (Storage page, "Planned maintenance"): no alarm, just when it should be back
    const plan = n.health.ok && !n.health.down ? null : await fetch("/workshop/_pause", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).then((p) => p && p.on ? p : null).catch(() => null);
    const h = n.health, age = Date.now() - (h.checked || 0), sz = (b) => b >= 1e12 ? (b / 1e12).toFixed(2) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : Math.round(b / 1e6) + " MB";
    const ago = (t) => { if (!t) return "never"; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
    const state = !h.ok || h.down ? "down" : age > 2.5 * n.every ? "slow" : "live", label = { live: "Live", slow: "Not checked lately", down: plan ? "Planned maintenance" : "Down" }[state];
    const used = h.totalBytes ? h.totalBytes - h.freeBytes : 0, pct = h.totalBytes ? used / h.totalBytes * 100 : 0;
    const line = plan ? `Planned maintenance · back about ${new Date(plan.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : state === "down" ? `Down · last seen ${ago(h.lastOk)}` : state === "slow" ? `Last checked ${ago(h.checked)}` : n.mediaLeft ? `Live · copying, ${n.mediaLeft} upload${n.mediaLeft === 1 ? "" : "s"} to go` : `Live · checked ${ago(h.checked)}`;
    const wsDown = state === "live" && h.workshop && h.workshop.down;
    const tip = `TerraMaster: ${label}` + (h.totalBytes ? ` · ${sz(h.freeBytes)} free of ${sz(h.totalBytes)}` : "") + ` · last check ${ago(h.checked)}` + (n.sync && n.sync.at ? ` · last copy ${ago(n.sync.at)}` : "");
    const tip2 = (h.uptime7 != null && h.checks7 > 4 ? ` · ${h.uptime7}% up over the last ${h.checks7 >= 600 ? "7 days" : Math.max(1, Math.round(h.checks7 / 96)) + " day" + (Math.round(h.checks7 / 96) > 1 ? "s" : "")}` : "") + (h.lastOutage && h.lastOutage.to ? ` · last outage ended ${ago(h.lastOutage.to)}` : "");
    // Server C: down for two checks in a row → a banner on every Studio page until it's back (it can be hidden for the session)
    if (!h.down || plan) document.getElementById("cbNasDown")?.remove();
    if (h.down && !plan && !sessionStorage.getItem("cb-nasdown-hide") && !document.getElementById("cbNasDown")) { const bn = document.createElement("div"); bn.id = "cbNasDown"; bn.setAttribute("role", "alert");
      bn.style.cssText = "position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:2147483000;max-width:min(640px,calc(100vw - 24px));background:#ba132f;color:#fff;font:600 14px/1.4 Inter,system-ui,sans-serif;padding:10px 14px;border-radius:12px;box-shadow:0 10px 30px #0004;display:flex;gap:12px;align-items:center";
      bn.innerHTML = `<span>The studio server (TerraMaster) is down since ${ago(h.downSince || h.lastOk)}. The app keeps working from Cloudflare; files kept only on the server won’t open until it’s back.</span><button type="button" aria-label="Hide" style="all:unset;cursor:pointer;font-size:18px;padding:0 4px">×</button>`;
      bn.querySelector("button").onclick = () => { sessionStorage.setItem("cb-nasdown-hide", "1"); bn.remove(); }; document.body.append(bn); }
    document.querySelectorAll(".cb-nas").forEach((el) => { el.hidden = false; el.classList.remove("live", "slow", "down"); el.classList.add(state); el.title = tip + tip2; el.setAttribute("aria-label", tip + tip2); el.dataset.tip = "TerraMaster: " + label;
      el.querySelector(".v").textContent = h.totalBytes ? `${sz(h.freeBytes)} free` : label; el.querySelector(".s").textContent = wsDown ? `Workshop down · last seen ${ago(h.workshop.lastOk)}` : line; if (wsDown) { el.classList.remove("live"); el.classList.add("slow"); }
      el.querySelector(".cb-sb i").style.width = Math.max(2, pct).toFixed(1) + "%";
      if (n.owner && !el.dataset.pick) { el.dataset.pick = "1"; el.style.cursor = "pointer"; el.addEventListener("click", (e) => { e.preventDefault(); pickServerCols(n); }); } });
  }).catch(() => {}); };
  nasLook(); document.addEventListener("visibilitychange", nasLook); addEventListener("focus", nasLook); setInterval(nasLook, 3 * 60000);
  // Server B: the owner picks which collections are saved on the TerraMaster first (D1 stays the backup). Off by default.
  const SRV = [
    ["Clients and brands", { clients: "Clients", cinfo: "Client details", company: "Business information", brand: "Brand kits", restrict: "Client page limits" }],
    ["Posts and planning", { posts: "Posts", pnotes: "Post notes", htag: "Saved captions, story plans and results", insights: "Post results", strategy: "Strategies", cplan: "Content plans", dpins: "Comments on strategies", dmauto: "Automatic Instagram messages", autos: "Automations" }],
    ["Designs and websites", { tmpl: "Templates", vproj: "Video projects", catalog: "Catalogs", sites: "Web pages", wblocks: "Saved web blocks", wlogic: "Web page logic", webds: "Web styles", wver: "Web page versions", pubpages: "Published pages", sreview: "Website reviews" }],
    ["Messages", { msgs: "Messages", mtopics: "Tickets", mread: "Read marks", mreact: "Reactions", tnotes: "Team notes", chats: "Website chats" }],
    ["Files and documents", { inbox: "Files from clients", contracts: "Agreements", invoices: "Invoices", dfiles: "Document files", hfiles: "Client drive", hboards: "Boards" }],
    ["Business", { products: "Products", events: "Events", links: "Link pages", briefs: "Project requests", beta: "Trial requests", feedback: "Feedback", tcols: "Task board columns", pproj: "Private projects" }],
  ];
  function pickServerCols(n) {
    const on = new Set(n.serverCols || []), can = n.canPick || [], known = new Set(SRV.flatMap(([, o]) => Object.keys(o))), rest = can.filter((c) => !known.has(c)), dl = document.createElement("dialog"), e2 = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const groups = [...SRV.map(([t, o]) => [t, Object.entries(o).filter(([k]) => can.includes(k))]), ["Other", rest.map((c) => [c, c])]].filter(([, L]) => L.length);
    dl.className = "cb-srv"; dl.setAttribute("aria-labelledby", "cbSrvT");
    dl.innerHTML = `<form><header><h2 id="cbSrvT">Save on the studio server first</h2><p>What you turn on is saved on the TerraMaster first, and Cloudflare keeps a backup copy. If the server is down, the app keeps working from the backup and catches up within 15 minutes.</p>${n.behind ? "<p><b>The server is catching up right now, so the app is reading from the backup.</b></p>" : ""}</header>
      <div class="bd">${groups.map(([t, L]) => `<fieldset><legend>${t}</legend><label class="all"><input type="checkbox" data-all><span>All</span></label><div class="g">${L.map(([k, l]) => `<label><input type="checkbox" value="${e2(k)}"${on.has(k) ? " checked" : ""}><span>${e2(l)}</span></label>`).join("")}</div></fieldset>`).join("")}</div>
      <footer><span class="n" role="status"></span><button type="button" class="x">Cancel</button><button class="s">Save</button></footer></form>`;
    const st = document.createElement("style"); st.textContent = `.cb-srv{position:fixed;inset:0;margin:auto;width:min(620px,94vw);height:fit-content;max-height:88vh;padding:0;border:3px solid #14100f;border-radius:0;box-shadow:6px 6px 0 #14100f;background:#fff;color:#14100f;font:15px/1.45 Inter,system-ui,sans-serif;overflow:hidden}.cb-srv::backdrop{background:rgba(20,16,15,.45)}
.cb-srv form{display:flex;flex-direction:column;max-height:calc(88vh - 6px);margin:0}.cb-srv header{padding:20px 22px 14px}.cb-srv h2{margin:0 0 6px;font:400 21px/1.15 "Archivo Black",Inter,sans-serif;text-transform:none;letter-spacing:0;color:inherit}.cb-srv p{margin:0;color:#5b5049;font-size:14px}.cb-srv p+p{margin-top:8px;color:#14100f}
.cb-srv .bd{overflow:auto;padding:0 22px;border-block:2px solid #14100f}.cb-srv fieldset{position:relative;margin:0;padding:16px 0;border:0;min-width:0}.cb-srv fieldset+fieldset{border-top:1px solid #e3dad0}.cb-srv legend{float:left;padding:0;font-weight:700;font-size:14px;line-height:24px}.cb-srv .all{position:absolute;right:0;top:12px;padding:4px 6px}.cb-srv .g{clear:both;display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;padding-top:6px}
.cb-srv label{display:flex;align-items:center;gap:10px;margin:0;padding:7px 6px;min-height:36px;box-sizing:border-box;cursor:pointer;font:500 14.5px/1.3 Inter,system-ui,sans-serif;color:#14100f;text-transform:none;letter-spacing:0}.cb-srv label:hover{background:#f6f0e9}.cb-srv input{appearance:none;-webkit-appearance:none;flex:none;width:20px;height:20px;margin:0;border:2px solid #14100f;border-radius:0;background:#fff;cursor:pointer;display:grid;place-content:center}.cb-srv input:checked,.cb-srv input:indeterminate{background:#ba132f}.cb-srv input:checked::before{content:"";width:10px;height:5px;border:solid #fff;border-width:0 0 2.5px 2.5px;transform:translateY(-1.5px) rotate(-45deg)}.cb-srv input:indeterminate::before{content:"";width:10px;height:2.5px;background:#fff}.cb-srv input:focus-visible,.cb-srv button:focus-visible{outline:3px solid #14100f;outline-offset:2px}
.cb-srv footer{display:flex;align-items:center;gap:10px;padding:14px 22px}.cb-srv .n{margin-right:auto;font-size:13.5px;color:#5b5049}.cb-srv button{font:700 12.5px "Space Mono",monospace;text-transform:uppercase;min-height:42px;padding:10px 18px;border:2px solid #14100f;border-radius:0;background:#fff;color:#14100f;cursor:pointer}.cb-srv button.s{background:#14100f;color:#fff}.cb-srv button:disabled{opacity:.5;cursor:default}
@media(max-width:520px){.cb-srv .g{grid-template-columns:1fr}.cb-srv header,.cb-srv footer{padding-inline:16px}.cb-srv .bd{padding-inline:16px}.cb-srv footer{flex-wrap:wrap}.cb-srv .n{width:100%}}`; dl.prepend(st);
    const one = () => [...dl.querySelectorAll(".g input")], msg = dl.querySelector(".n");
    const count = () => { const k = one().filter((i) => i.checked).length; msg.textContent = k ? `${k} of ${one().length} turned on` : "Nothing turned on"; dl.querySelectorAll("fieldset").forEach((f) => { const L = [...f.querySelectorAll(".g input")], c = L.filter((i) => i.checked).length, a = f.querySelector("[data-all]"); a.checked = c === L.length; a.indeterminate = c > 0 && c < L.length; }); };
    dl.addEventListener("change", (e) => { if (e.target.matches("[data-all]")) e.target.closest("fieldset").querySelectorAll(".g input").forEach((i) => { i.checked = e.target.checked; }); count(); });
    dl.querySelector(".x").onclick = () => dl.close(); dl.addEventListener("close", () => dl.remove());
    dl.querySelector("form").onsubmit = (e) => { e.preventDefault(); const cols = one().filter((i) => i.checked).map((i) => i.value), b = dl.querySelector(".s"); b.disabled = true;
      fetch("/calendar/api/nas/cols", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ cols }) }).then((r) => r.ok ? r.json() : Promise.reject(r)).then((j) => { n.serverCols = j.cols; dl.close(); }).catch(() => { b.disabled = false; msg.textContent = "Couldn’t save. Try again."; }); };
    document.body.append(dl); count(); dl.showModal();
  }
  const put = () => {
    document.documentElement.classList.add("cb-nav"); document.documentElement.classList.toggle("cb-wide", wide); tog.setAttribute("aria-expanded", String(wide));
    if (!document.head.contains(st)) document.head.appendChild(st);
    for (const el of [side, tabs, scrim, sheet]) if (!document.body.contains(el)) document.body.appendChild(el);
  };
  document.body ? put() : addEventListener("DOMContentLoaded", put);
  // iPhone Safari: when the toolbar shrinks while scrolling, fixed bottom bars float up. Pin the tab bar to the visible screen bottom.
  const vv = window.visualViewport;
  // keep the tab bar plainly fixed (moving it with the visual viewport made it jump while scrolling on iPhone);
  // just hide it while the keyboard is up
  // on phones, make the body the scroller (see html.cb-app) and keep window.scrollTo / scroll listeners working
  if (matchMedia("(max-width:899px)").matches && !/builder\.html|templates\.html/.test(location.pathname)) {
    const app = () => { const H = document.documentElement, B = document.body; H.classList.add("cb-app");
    const st = window.scrollTo.bind(window); window.scrollTo = function (x, y) { if (typeof x === "object" && x) B.scrollTo(x); else B.scrollTo(x || 0, y || 0); st.apply(window, arguments); };
    B.addEventListener("scroll", () => dispatchEvent(new Event("scroll")), { passive: true }); };
    document.body ? app() : addEventListener("DOMContentLoaded", app); }
  if (vv) { const kb = () => document.documentElement.classList.toggle("cb-kb", vv.height < innerHeight * 0.75 && !!(document.activeElement && document.activeElement.matches("input,textarea,select,[contenteditable]"))); vv.addEventListener("resize", kb); addEventListener("focusin", kb); addEventListener("focusout", () => setTimeout(kb, 50)); }
  // Some tools rebuild their whole page after loading; put the navigation back if it disappears.
  setInterval(() => { if (!document.hidden && document.body && !document.getElementById("cb-side")) put(); }, 700);
})();

/* Home Screen app + push notifications for the design team */
(function () {
  const add = (tag, attrs) => { if (document.head.querySelector(`${tag}[${Object.keys(attrs)[0]}="${Object.values(attrs)[0]}"]`)) return; const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); document.head.append(e); };
  add("link", { rel: "manifest", href: "/desk/manifest.webmanifest" }); add("link", { rel: "apple-touch-icon", href: "/desk/icon-180.png" });
  add("meta", { name: "apple-mobile-web-app-capable", content: "yes" }); add("meta", { name: "apple-mobile-web-app-title", content: "Studio" }); add("meta", { name: "theme-color", content: "#14100f" });
  const reg = "serviceWorker" in navigator ? navigator.serviceWorker.register("/desk/sw.js").catch(() => null) : Promise.resolve(null);
  const b64 = (s) => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
  const iOS = /iP(ad|hone|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  window.cbPush = {
    state: async () => { if (!("PushManager" in window) || !("Notification" in window)) return iOS && !standalone ? "home" : "unsupported"; const r = await reg; const s = r && await r.pushManager.getSubscription(); return s && Notification.permission === "granted" ? "on" : Notification.permission === "denied" ? "blocked" : "off"; },
    enable: async () => {
      if (!("PushManager" in window)) return iOS && !standalone ? "home" : "unsupported";
      const p = await Notification.requestPermission(); if (p !== "granted") return "blocked";
      const r = await reg; if (!r) return "unsupported";
      const { key } = await (await fetch("/calendar/api/push/key")).json();
      const sub = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
      try { await (await caches.open("cb-notif")).put("/cb-notif/test", new Response(String(Date.now()))); } catch (e) {} // so the test notification says what it is (desk/sw.js)
      await fetch("/calendar/api/push/sub", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON(), device: navigator.userAgent.slice(0, 120), test: true }) });
      return "on"; },
    disable: async () => { const r = await reg, s = r && await r.pushManager.getSubscription(); if (s) { await fetch("/calendar/api/push/sub", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: s.toJSON(), off: true }) }); await s.unsubscribe(); } return "off"; }
  };
})();

/* Phone: hide the tab bar while any page pop-up/sheet is open, so its bottom (Send, Save…) isn't covered. */
(() => {
  const mine = (el) => el.closest("#cb-tabs,#cb-sheet,#cb-scrim,#cb-side,.cb-fm");
  let q = 0;
  const check = () => { q = 0;
    if (!matchMedia("(max-width:899px)").matches) return document.documentElement.classList.remove("cb-modal");
    const W = innerWidth, H = innerHeight; let open = false;
    for (const el of document.body.querySelectorAll("*")) {
      if (mine(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" || cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= W * .9 && (r.height >= H * .5) && r.bottom >= H - 2) { open = true; break; }
    }
    document.documentElement.classList.toggle("cb-modal", open);
  };
  const go = () => { if (!q) q = requestAnimationFrame(check); };
  const start = () => { new MutationObserver(go).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open"] }); addEventListener("resize", go); go(); };
  document.body ? start() : addEventListener("DOMContentLoaded", start);
})();
(() => { if (window.__cbCres) return; const s = document.createElement("script"); s.src = "/js/cb-cres.js?v=11"; s.defer = true; document.head.append(s); })(); // Cres, the caterpillar assistant
dispatchEvent(new Event("cb-bar")); // the menu is ready: the caterpillar moves its button in
(() => { if (window.__cbMascot || location.pathname.startsWith("/calendar")) return; const s = document.createElement("script"); s.src = "/js/cb-mascot.js?v=6"; s.defer = true; document.head.append(s); })(); // the walking caterpillar on every Studio page (not client dashboards)
(() => { const s = document.createElement("script"); s.src = "/js/cb-phone-save.js?v=1"; document.head.append(s); })(); // on a phone, downloads open the share menu
