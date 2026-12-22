/* Script Lab rules: beats, splitting, timing, drop points and comparing two reels.
   No page code here. The browser pages, the Worker (worker/academy.js) and scripts/test-academy.mjs all load this
   same file, so a result means the same thing everywhere. The words come from docs/script-frameworks.md. */
(function (g) {
  const LINKS = ['And', 'But', 'Therefore'];
  // max = the latest start (seconds) that usually still works in a short reel; a guide, not a law
  const BEATS = [
    { k: 'cue', n: 'Cue', link: 'And', max: 0, tip: 'The first words or picture. The right person recognises themselves.' },
    { k: 'intro', n: 'Intro', link: 'And', max: 4, tip: 'One line of context. No greeting, no company history.' },
    { k: 'gap', n: 'Gap', link: 'And', max: 8, tip: 'What they don’t know yet. Opens a question the reel will close.' },
    { k: 'but', n: 'But', link: 'But', max: 12, tip: 'The problem or surprise. This is where the story turns.' },
    { k: 'hook', n: 'Hook', link: 'Therefore', max: 16, tip: 'The reason to stay: the promise, the reveal or the proof.' },
    { k: 'takeaway', n: 'Takeaway + ask', link: 'Therefore', max: null, tip: 'One thing to remember and one thing to do.' },
  ];
  const beatOf = (k) => BEATS.find((b) => b.k === k) || BEATS[0];
  // the one thing to change next time, the beat it belongs to and the lesson that teaches it
  const CHANGES = [
    { k: 'opening', n: 'The opening', beat: 'cue', lesson: 'hooks-2' },
    { k: 'intro', n: 'A shorter intro', beat: 'intro', lesson: 'hooks-3' },
    { k: 'gap', n: 'A clearer open question', beat: 'gap', lesson: 'abt-3' },
    { k: 'but', n: 'The But', beat: 'but', lesson: 'abt-2' },
    { k: 'hook', n: 'Hook timing', beat: 'hook', lesson: 'fix-2' },
    { k: 'takeaway', n: 'The takeaway and ask', beat: 'takeaway', lesson: 'abt-3' },
    { k: 'pacing', n: 'Cuts and pacing', beat: '', lesson: 'edit-1' },
    { k: 'captions', n: 'On-screen text', beat: '', lesson: 'edit-2' },
    { k: 'length', n: 'A shorter video', beat: '', lesson: 'edit-3' },
    { k: 'filming', n: 'Light, sound or framing', beat: '', lesson: 'film-1' },
  ];
  const changeOf = (k) => CHANGES.find((c) => c.k === k) || null;

  const WPS = 2.5; // about 150 spoken words a minute
  const words = (s) => (String(s || '').match(/[\p{L}\p{N}’'-]+/gu) || []).length;
  const round = (n) => Math.round(n * 10) / 10;
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);

  const LABEL = /^\s*[\[(]?\s*(cue|intro|gap|but|hook|takeaway(?:\s*\+\s*ask)?|ask|cta|pista|introducci[oó]n|vac[ií]o|pero|gancho|conclusi[oó]n|cierre)\s*[\])]?\s*[:\-–]\s*/i;
  const LABEL_KEY = { cue: 'cue', pista: 'cue', intro: 'intro', gap: 'gap', but: 'but', pero: 'but', hook: 'hook', gancho: 'hook', ask: 'takeaway', cta: 'takeaway', cierre: 'takeaway' };
  const labelKey = (s) => { s = s.toLowerCase(); return LABEL_KEY[s] || (/^takeaway|^conclusi/.test(s) ? 'takeaway' : /^introducci/.test(s) ? 'intro' : /^vac/.test(s) ? 'gap' : 'cue'); };
  const TURN = /^(but|however|except|yet|the problem is|here[’']s the problem|pero|sin embargo|el problema es)(?![\p{L}])/iu;
  const ASK = /^(so |now |follow|save|comment|send|share|dm |book|try |click|tap|as[ií] que|ahora|s[ií]gue|gu[aá]rda|comenta|env[ií]a|comparte|reserva|prueba)/i;

  /* Labelled script ("Hook: …"): the labels decide. Otherwise a best guess the person corrects. */
  function splitScript(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    let out = [];
    if (lines.some((l) => LABEL.test(l))) {
      for (const l of lines) {
        const m = l.match(LABEL), t = m ? l.slice(m[0].length).trim() : l;
        if (m) out.push({ k: labelKey(m[1]), text: t });
        else if (out.length) out[out.length - 1].text = (out[out.length - 1].text + ' ' + t).trim();
        else out.push({ k: 'cue', text: t });
      }
    } else {
      const s = lines.flatMap((l) => l.match(/[^.!?…]+[.!?…]*["”']?\s*/g) || [l]).map((x) => x.trim()).filter(Boolean);
      const n = s.length, keys = new Array(n).fill('');
      let end = n > 2 ? n - 1 : n; // the last line closes the reel; so does an ask just before it
      if (end > 3 && ASK.test(s[end - 1])) end--;
      for (let i = end; i < n; i++) keys[i] = 'takeaway';
      const b = s.findIndex((x, i) => i > 0 && i < end && TURN.test(x));
      const head = b > 0 ? b : Math.min(end, 3);
      for (let i = 0; i < head; i++) keys[i] = i === 0 ? 'cue' : i === 1 && head > 2 ? 'intro' : 'gap';
      if (b > 0) keys[b] = 'but';
      for (let i = b > 0 ? b + 1 : head; i < end; i++) keys[i] = 'hook';
      s.forEach((x, i) => { const p = out[out.length - 1]; if (p && p.k === keys[i]) p.text += ' ' + x; else out.push({ k: keys[i], text: x }); });
    }
    return retime(out.map((x) => ({ k: x.k, link: beatOf(x.k).link, text: x.text, t: 0 })));
  }
  /* start times from the number of words; fitted to the real length when it is known */
  function retime(beats, length) {
    const total = beats.reduce((a, b) => a + words(b.text), 0), len = num(length);
    const sec = len > 0 && total ? len / total : 1 / WPS; let at = 0;
    return beats.map((b) => { const r = { ...b, t: round(at) }; at += words(b.text) * sec; return r; });
  }
  const speakTime = (beats) => round(beats.reduce((a, b) => a + words(b.text), 0) / WPS);
  const sorted = (beats) => [...(beats || [])].sort((a, b) => (+a.t || 0) - (+b.t || 0));
  function beatAt(beats, t) { let r = null; for (const b of sorted(beats)) { if ((+b.t || 0) <= t + 0.001) r = b; else break; } return r; }

  /* things that commonly lose people, in the order they happen */
  function checks(beats) {
    const b = sorted(beats), out = [], first = (k) => b.find((x) => x.k === k); if (!b.length) return out;
    const after = b[1]; if (after && after.t > 4) out.push('The first beat runs past 4 seconds. Cut it to one short line.');
    if (/^(hi|hello|hey|welcome|hola|bienvenid)/i.test(b[0].text || '')) out.push('It opens with a greeting. Start with the line that names their situation.');
    const but = first('but'), hook = first('hook'), intro = first('intro');
    if (intro && but && but.t - intro.t > 10) out.push('There are more than 10 seconds before the turn. Trim the intro or the gap.');
    if (!but) out.push('There is no But. Add the problem or surprise that turns the story.');
    if (!hook) out.push('There is no Hook. Say what they get by staying.');
    else if (hook.t > beatOf('hook').max) out.push('The hook comes late. Try to land it in the first 16 seconds.');
    if (!first('takeaway')) out.push('There is no takeaway. End with one thing to remember and one thing to do.');
    return out;
  }

  /* The retention line. Instagram's API has no per-second curve, so it is built from what we really know:
     100% at 0:00, the skip rate at 0:03 (API) and the points tapped while looking at Instagram's own graph. */
  function points(script, reel) {
    const m = (reel && reel.metrics) || {}, skip = num(m.skip), len = num(script && script.length);
    const taps = ((script && script.drops) || []).map((d) => ({ t: num(d.t), pct: num(d.pct), src: 'tap' })).filter((d) => d.t !== null);
    const p = taps.filter((d) => d.pct !== null);
    if (skip !== null && (!len || len > 3) && !p.some((d) => Math.abs(d.t - 3) < 0.3)) p.push({ t: 3, pct: Math.max(0, 100 - skip), src: 'api' });
    if (!p.length) return [];
    if (!p.some((d) => d.t === 0)) p.push({ t: 0, pct: 100, src: 'start' });
    return p.sort((a, b) => a.t - b.t);
  }
  /* The biggest drop. With percentages: the largest fall between two points. Without: the beat tapped most often, if one clearly leads. */
  function biggestDrop(script, reel) {
    const beats = (script && script.beats) || [], p = points(script, reel); let best = null;
    for (let i = 1; i < p.length; i++) { const size = round(p[i - 1].pct - p[i].pct); if (size > 0 && (!best || size > best.size)) best = { from: p[i - 1].t, t: p[i].t, size }; }
    if (best && p.some((x) => x.src === 'tap')) return { ...best, beat: beatAt(beats, best.t) };
    const taps = ((script && script.drops) || []).filter((d) => num(d.t) !== null); if (!taps.length) return best ? { ...best, beat: beatAt(beats, best.t) } : null;
    const n = new Map(); for (const d of taps) { const b = beatAt(beats, +d.t); if (b) n.set(b, (n.get(b) || 0) + 1); }
    const top = [...n].sort((a, b) => b[1] - a[1]); if (!top.length || (top[1] && top[1][1] === top[0][1])) return null;
    const t = Math.min(...taps.filter((d) => beatAt(beats, +d.t) === top[0][0]).map((d) => +d.t));
    return { t, from: t, size: null, beat: top[0][0] };
  }
  function measure(script, reel) {
    const m = (reel && reel.metrics) || {}, avg = num(m.avg), len = num(script && script.length), d = biggestDrop(script, reel);
    return { avg, length: len, pct: avg !== null && len ? round(avg / len * 100) : null, skip: num(m.skip), views: num(m.views), drop: d ? { t: d.t, size: d.size, beat: d.beat ? d.beat.k : '' } : null };
  }
  /* Did the change help? Average watch time decides: as a share of the video when both lengths are known, in seconds otherwise.
     Under 5% either way counts as the same. With no watch time, the size (or else the time) of the biggest drop decides. */
  function compare(a, b) {
    const rel = (x, y) => (y - x) / Math.max(Math.abs(x), 0.01), call = (r) => (r >= 0.05 ? 'better' : r <= -0.05 ? 'worse' : 'same');
    if (!a || !b) return { result: 'waiting', by: '' };
    if (a.pct !== null && b.pct !== null) return { result: call(rel(a.pct, b.pct)), by: 'pct', change: Math.round(rel(a.pct, b.pct) * 100) };
    if (a.avg !== null && b.avg !== null) return { result: call(rel(a.avg, b.avg)), by: 'avg', change: Math.round(rel(a.avg, b.avg) * 100) };
    if (a.drop && b.drop) {
      if (a.drop.size && b.drop.size) return { result: call(rel(b.drop.size, a.drop.size)), by: 'drop' };
      return { result: b.drop.t - a.drop.t >= 1 ? 'better' : a.drop.t - b.drop.t >= 1 ? 'worse' : 'same', by: 'dropAt' };
    }
    return { result: 'waiting', by: '' };
  }
  const clock = (s) => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60), r = Math.round((s - m * 60) * 10) / 10; return m + ':' + (r < 10 ? '0' : '') + (Number.isInteger(r) ? r : r.toFixed(1)); };
  /* "0:07", "7", "7.5" → seconds */
  const parseClock = (v) => { const m = String(v ?? '').trim().replace(',', '.').match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? round((+m[1] || 0) * 60 + +m[2]) : null; };

  g.AcademyCore = { LINKS, BEATS, CHANGES, beatOf, changeOf, splitScript, retime, speakTime, sorted, beatAt, checks, points, biggestDrop, measure, compare, clock, parseClock, num };
})(globalThis);
