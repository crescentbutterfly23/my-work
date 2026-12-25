/* Color themes for the New Year templates, shared by the video and the giveaway. Each has a dark (words and strips), a bright (the color people remember) and a paper.
   Themes.from(color) builds a readable set around any one color; Themes.close(set) says when two picks are too alike to read. */
(function () {
  const list = [["New year aqua", "#0f434c", "#85ced1", "#f0eee9"], ["Gold", "#2b2113", "#e0b458", "#faf4e6"], ["Purple", "#46246d", "#cdb3ea", "#f5f1f9"], ["Midnight", "#17264a", "#aebfe2", "#f3f3ef"], ["Emerald", "#104536", "#9fd3b6", "#f4f3ea"], ["Sky", "#143f7d", "#a5cff2", "#f2f6f9"], ["Red", "#94201c", "#f6bfa0", "#f9f1e7"], ["Pink", "#7f2852", "#f5b7cf", "#fbf2f5"], ["Sunset", "#7a2f14", "#f6b26b", "#fdf4e6"], ["Mocha", "#472d20", "#d6b697", "#f6f0e7"], ["Silver", "#2c3238", "#c3cad0", "#f4f5f6"], ["Black and white", "#161616", "#e2dfd9", "#faf9f7"]]
    .map(([name, deep, soft, paper]) => ({ name, deep, soft, paper }));
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), hex = (c) => "#" + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("");
  const lum = (h) => { const [r, g, b] = rgb(h).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
  function from(c) {
    const v = rgb(c), flat = Math.max(...v) - Math.min(...v) < .12; if (flat && lum(c) > .8) return { name: "Yours", deep: mix(c, "#1a1a1c", .9), soft: mix(c, "#8a8a8a", .22), paper: mix(c, "#ffffff", .5) };
    const paper = mix(c, "#fdfbf7", .9); let deep = c, soft = c;
    if (lum(c) > .22) for (let k = .3; k < 1 && contrast(deep, soft) < 5; k += .04) deep = mix(c, "#0c0c10", k);
    else { for (let k = .1; k < .9 && contrast(deep, paper) < 5; k += .04) deep = mix(c, "#0c0c10", k); for (let k = .4; k < .95 && contrast(deep, soft) < 4.6; k += .04) soft = mix(c, "#ffffff", k); }
    return { name: "Yours", deep, soft, paper };
  }
  const close = (p) => (contrast(p.deep, p.paper) < 3 || contrast(p.deep, p.soft) < 3 ? "Dark is close to another color, so some words may be hard to read. Try a darker one." : "");
  const chip = (b, t) => { const s = document.createElement("i"); s.style.background = `linear-gradient(90deg,${t.soft} 0 50%,${t.deep} 50% 78%,${t.paper} 78%)`; b.className = "chip"; b.replaceChildren(s, t.name); };
  window.Themes = { list, from, close, contrast, chip };
})();
