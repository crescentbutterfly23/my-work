/* Drawn pictures for the print shop, used until a product has its own photo. Each is a flat drawing on a brand color, picked from the product's name or by the studio. */
(function (root) {
  const R = "#ba132f", K = "#1a1614", P = "#f3bfd0", C = "#fbf5ec", D = "#e2d3c1", S = 'stroke="#1a1614" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  const fly = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0C-7-11-21-13-20-3-19 5-8 5 0 2 8 5 19 5 20-3 21-13 7-11 0 0Z" fill="${R}"/><path d="M0 2C-6 4-13 9-9 14-5 18 0 11 0 4 0 11 5 18 9 14 13 9 6 4 0 2Z" fill="${R}"/></g>`;
  const bars = (x, y, w, n, gap = 10) => Array.from({ length: n }, (_, i) => `<path d="M${x} ${y + i * gap}h${i === n - 1 ? w * 0.6 : w}" stroke="${D}" stroke-width="4" stroke-linecap="round"/>`).join("");
  const A = {
    cards: ["Cards", P, `<g transform="rotate(-9 100 75)"><rect x="44" y="52" width="96" height="58" fill="${K}" ${S}/></g><g transform="rotate(5 100 75)"><rect x="58" y="44" width="96" height="58" fill="${C}" ${S}/>${fly(82, 70, 0.8)}${bars(108, 64, 34, 3)}</g>`],
    flyer: ["Flyer", "#e8a33d", `<g transform="rotate(7 100 75)"><rect x="72" y="22" width="78" height="106" fill="${R}" ${S}/></g><g transform="rotate(-4 90 75)"><rect x="54" y="22" width="78" height="106" fill="${C}" ${S}/><path d="M54 22h78v48H54z" fill="${K}"/>${fly(93, 48, 1)}${bars(66, 84, 54, 4)}</g>`],
    trifold: ["Brochure", "#a9c4a4", `<path d="M40 36l40-12v90l-40 12z" fill="${C}" ${S}/><path d="M80 24l40 12v90l-40-12z" fill="${P}" ${S}/><path d="M120 36l40-12v90l-40 12z" fill="${C}" ${S}/>${fly(100, 62, 0.9)}<path d="M50 56l20-6M50 70l20-6M50 84l20-6M130 50l20-6M130 64l20-6M130 78l20-6" stroke="${D}" stroke-width="4" stroke-linecap="round"/>`],
    tumbler: ["Tumbler", R, `<path d="M124 14l-12 26" stroke="${P}" stroke-width="7" stroke-linecap="round"/><path d="M70 44h60l-9 88H79z" fill="${C}" ${S}/><path d="M64 32h72v13H64z" fill="${K}" ${S}/><path d="M73 72h54l-3 34H76z" fill="${P}"/>${fly(100, 89, 0.95)}`],
    book: ["Book", "#8fb6c9", `<path d="M100 40c-16-12-40-12-60-8v82c20-4 44-4 60 8 16-12 40-12 60-8V32c-20-4-44-4-60 8z" fill="${C}" ${S}/><path d="M100 40v82" ${S}/>${bars(52, 54, 34, 4, 13)}${fly(130, 72, 1)}`],
    sticker: ["Stickers", P, `<circle cx="76" cy="66" r="36" fill="${C}" ${S}/>${fly(76, 66, 1.3)}<path d="M104 78h50v32l-16 16h-34z" fill="${R}" ${S}/><path d="M154 110h-16v16z" fill="${D}" ${S}/>`],
    poster: ["Poster", "#e8a33d", `<path d="M58 22h84v106H58z" fill="${K}" ${S}/><path d="M66 30h68v90H66z" fill="${P}"/>${fly(100, 66, 1.7)}<path d="M78 104h44" stroke="${K}" stroke-width="5" stroke-linecap="round"/><path d="M58 22l-8-6M142 22l8-6" ${S}/>`],
    shirt: ["Shirt", "#8fb6c9", `<path d="M78 26l-34 18 12 26 14-6v62h60V64l14 6 12-26-34-18c-8 12-36 12-44 0z" fill="${C}" ${S}/>${fly(100, 76, 1.2)}`],
    other: ["Something else", "#a9c4a4", `<path d="M50 52l50-24 50 24v52l-50 24-50-24z" fill="${C}" ${S}/><path d="M50 52l50 24 50-24M100 76v52" fill="none" ${S}/><path d="M75 40l50 24v18" fill="none" stroke="${R}" stroke-width="7" stroke-linejoin="round"/>`],
  };
  const guess = (n) => (/card|tarjeta/i.test(n) ? "cards" : /flyer|volante|leaflet/i.test(n) ? "flyer" : /fold|brochure|folleto|tr[ií]ptico/i.test(n) ? "trifold" : /tumbler|mug|cup|vaso|taza|termo/i.test(n) ? "tumbler" : /book|magazine|zine|catalog|libro|revista|menu|men[uú]/i.test(n) ? "book" : /sticker|label|etiqueta|calcoman/i.test(n) ? "sticker" : /poster|banner|sign|cartel|p[oó]ster|print/i.test(n) ? "poster" : /shirt|tee|camis|hoodie/i.test(n) ? "shirt" : "other");
  const kind = (i) => (A[i.art] ? i.art : guess(i.name || ""));
  const art = (k) => `<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0h200v150H0z" fill="${A[k][1]}"/><circle cx="100" cy="77" r="62" fill="#fff" opacity=".22"/>${A[k][2]}</svg>`;
  /* Several prints together, for the top of the page */
  const scene = () => `<svg viewBox="0 0 420 220" aria-hidden="true"><g transform="translate(8 38) scale(1.1)">${A.flyer[2]}</g><g transform="translate(236 6) scale(1.25)">${A.tumbler[2]}</g><g transform="translate(104 62) scale(1.05)">${A.cards[2]}</g></svg>`;
  root.cbShopArt = { KINDS: Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v[0]])), kind, art, scene };
})(typeof window === "undefined" ? globalThis : window);
