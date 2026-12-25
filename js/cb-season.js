/* Which free kits lead: Christmas from December 1 to 25, New Year's from the 26th. The page is written the New Year way; this puts Christmas first while it lasts.
   data-xmas="…" is the Christmas wording, data-xfirst moves a piece to the front of its group, data-xonly shows only then, data-xnot hides then.
   Add ?season=christmas or ?season=newyear to a page to preview either one. */
(function () {
  var d = new Date(), q = (location.search.match(/[?&]season=(\w+)/) || [])[1], on = q ? q === "christmas" : d.getMonth() === 11 && d.getDate() < 26, each = function (s, f) { [].forEach.call(document.querySelectorAll(s), f); };
  document.documentElement.classList.toggle("xmas", on);
  each("[data-xonly]", function (e) { e.hidden = !on; }); each("[data-xnot]", function (e) { e.hidden = on; });
  if (!on) return;
  each("[data-xmas]", function (e) { e.textContent = e.getAttribute("data-xmas"); });
  each("[data-xfirst]", function (e) { var s = e.getAttribute("data-xfirst"), b = s ? document.querySelector(s) : e.parentNode.firstElementChild; if (b && b !== e) b.parentNode.insertBefore(e, b); if (e.matches(".btn")) [].forEach.call(e.parentNode.children, function (x) { x.classList.toggle("hot", x === e); }); });
})();
