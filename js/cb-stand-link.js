/* Puts "Brand stand" in the Workshop's own menus, for the studio: Create > 3D and packaging, and the + menu inside the 3D tool.
   The Workshop itself is a built app on the NAS, so this adds one button at the end of a list it has already drawn. */
(() => {
  if (window.cbStandLink) return; window.cbStandLink = true;
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18l-2-5H5z"/><rect x="8" y="4" width="8" height="8" rx="1"/><path d="M12 12v3"/></svg>';
  const open = (menu) => { window.open('/desk/stand.html', '_blank', 'noopener'); menu.parentElement?.querySelector(':scope > button')?.click(); }; // and fold the menu away
  const button = (cls, html, menu) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('role', 'menuitem'); b.dataset.cbStand = ''; b.innerHTML = html; b.addEventListener('click', () => open(menu)); return b; };
  const look = () => {
    for (const first of document.querySelectorAll('.create-menu [data-tour="create-model3d"]')) { const g = first.parentElement;
      if (!g.querySelector('[data-cb-stand]')) g.append(button('create-item', `<span class="create-glyph" style="background:#ba132f">${ICON}</span><span class="create-text"><span class="create-label">Brand stand</span><span class="muted small">A desk stand with a brand's logo, signs and coins, ready to 3D print</span></span>`, g.closest('.create-menu'))); }
    for (const b of document.querySelectorAll('.create-menu [data-cb-stand]')) if (!b.parentElement.querySelector('[data-tour="create-model3d"]')) b.remove(); // the group was folded
    for (const m of document.querySelectorAll('.m3d-addmenu')) if (!m.querySelector('[data-cb-stand]')) m.append(document.createElement('hr'), button('', `<span>${ICON} Brand stand…</span><span class="muted small">logo, signs, coins</span>`, m));
  };
  let due = 0; new MutationObserver(() => { if (!due) { due = 1; queueMicrotask(() => { due = 0; look(); }); } }).observe(document.documentElement, { childList: true, subtree: true }); look();
})();
