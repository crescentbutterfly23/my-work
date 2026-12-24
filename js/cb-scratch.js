/* Scratch-off cards and coupons (worker/rewards.js draws the page). The foil is a canvas over the words;
   once about half is gone the rest fades away. Everything also works with a button, so nobody has to scratch. */
(function () {
  var C = window.cbCard; if (!C || C.t === 'off') return;
  var $ = function (s) { return document.querySelector(s); }, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function foil(box, words, done) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), k = Math.min(3, window.devicePixelRatio || 1), W = 0, H = 0, down = false, from = null, hit = {}, over = false, R = 0, N = 14; c.setAttribute('aria-hidden', 'true'); box.append(c);
    function paint() {
      W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; c.width = W * k; c.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); R = Math.max(11, Math.min(W, H) * (words ? .13 : .24)); hit = {};
      g.globalCompositeOperation = 'source-over'; g.fillStyle = C.foil; g.fillRect(0, 0, W, H);
      // milled lines and a band of light, so it reads as foil in any brand colour
      g.save(); g.globalAlpha = .1; g.strokeStyle = C.on; g.lineWidth = 1; for (var x = -H; x < W; x += 7) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); } g.restore();
      var l = g.createLinearGradient(0, 0, W, H); l.addColorStop(.2, 'rgba(255,255,255,0)'); l.addColorStop(.45, 'rgba(255,255,255,.34)'); l.addColorStop(.7, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, W, H);
      if (!words) return; var fam = getComputedStyle(document.querySelector('h1')).fontFamily, z = 32; g.fillStyle = C.on; g.textAlign = 'center'; g.textBaseline = 'middle'; do { g.font = '700 ' + z + 'px ' + fam; } while (g.measureText(words[0]).width > W - 40 && --z > 16); g.fillText(words[0], W / 2, H / 2 - 12); g.font = '400 16px ' + getComputedStyle(document.body).fontFamily; g.fillText(words[1], W / 2, H / 2 + 20, W - 30);
    }
    function at(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function rub(p) { g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineWidth = R * 2; g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(p[0] + .01, p[1]); g.stroke();
      var d = Math.hypot(p[0] - from[0], p[1] - from[1]), n = Math.max(1, Math.ceil(d / (R / 2))); for (var s = 0; s <= n; s++) { var X = from[0] + (p[0] - from[0]) * s / n, Y = from[1] + (p[1] - from[1]) * s / n; for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) if (Math.hypot((i + .5) * W / N - X, (j + .5) * H / N - Y) < R) hit[i * N + j] = 1; }
      from = p; if (Object.keys(hit).length / (N * N) > .48) finish(); }
    function finish() { if (over) return; over = true; box.classList.remove('shut'); c.classList.add('gone'); setTimeout(function () { c.remove(); }, calm ? 0 : 600); done(box); }
    c.addEventListener('pointerdown', function (e) { if (over) return; down = true; from = at(e); try { c.setPointerCapture(e.pointerId); } catch (x) {} box.classList.remove('shut'); rub(from); }); c.addEventListener('pointermove', function (e) { if (!down || over) return; (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function (q) { if (!over) rub(at(q)); }); });
    ['pointerup', 'pointercancel'].forEach(function (t) { c.addEventListener(t, function () { down = false; }); });
    paint(); if (words && document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!over && !Object.keys(hit).length) paint(); });
    var w0 = W; addEventListener('resize', function () { if (!over && box.clientWidth !== w0) { w0 = box.clientWidth; paint(); } });
    return finish; }
  var party = function (el) { if (calm || !window.cbFx || !cbFx.confetti) return; var r = el.getBoundingClientRect(); cbFx.confetti(r.left + r.width / 2, r.top + r.height / 2); };
  var tell = function (b) { return fetch(location.pathname, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), keepalive: true }); };

  var sc = $('#sc'), skip = $('#skip'), first = $('#first');
  if (sc && !(first && first.hidden)) { sc.classList.add('shut'); var go = foil(sc, [C.w.scratch, C.w.sub], function (b) { skip.hidden = true; $('#after').hidden = false; party(b); }); skip.onclick = function () { go(); var n = $('#after').querySelector('button'); if (n) n.focus(); }; }
  if (C.t === 'coupon') { var cp = $('#copy'); if (cp) cp.onclick = function () { navigator.clipboard.writeText($('#code').textContent).then(function () { cp.textContent = C.w.copied; setTimeout(function () { cp.textContent = C.w.copy; }, 2000); }).catch(function () {}); }; return; }

  // the card: one foil spot for every order that is new since they last looked
  var most = 0; function spots() { document.querySelectorAll('.sp li.new').forEach(function (li) { var end = foil(li, null, function () { li.setAttribute('aria-label', li.getAttribute('aria-label').split(',')[0]); li.classList.remove('new'); li.removeAttribute('tabindex'); li.removeAttribute('role'); most = Math.max(most, +li.dataset.n); if (!document.querySelector('.sp li.new')) tell({ act: 'seen', n: C.n }).catch(function () {}); if (C.won && !document.querySelector('.sp li.new')) party($('.won')); else party(li); });
    li.tabIndex = 0; li.setAttribute('role', 'button'); li.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); end(); } }; }); }
  var qr = $('#qr'); if (qr && window.qrcode) { var q = qrcode(0, 'M'); q.addData(C.scan); q.make(); var n = q.getModuleCount(), d = ''; for (var r = 0; r < n; r++) for (var i = 0; i < n; i++) if (q.isDark(r, i)) d += 'M' + i + ' ' + r + 'h1v1h-1z'; qr.innerHTML = '<svg viewBox="0 0 ' + n + ' ' + n + '" role="img" aria-label="QR" shape-rendering="crispEdges"><path d="' + d + '"/></svg>'; }
  var open = $('#open'); if (open) open.onclick = function () { tell({ act: 'seen', n: 0 }).catch(function () {}); first.hidden = true; $('#mine').hidden = false; spots(); scrollTo(0, 0); };
  if (!first || first.hidden) spots();
  // an order counted at the shop shows up by itself when they look at the card again
  var hid = 0; document.addEventListener('visibilitychange', function () { if (document.hidden) hid = Date.now(); else if (hid && Date.now() - hid > 4000 && !document.querySelector('.sp li.new') && !(first && !first.hidden)) location.reload(); });
  var self = $('#self'), pin = $('#pin'); if (self) { self.onclick = function () { self.hidden = true; pin.hidden = false; $('#ph').hidden = false; pin.querySelector('input').focus(); };
    pin.onsubmit = function (e) { e.preventDefault(); var b = pin.querySelector('button'), er = $('#er'); b.disabled = true; er.textContent = ''; tell({ act: 'mark', pin: pin.querySelector('input').value.trim() }).then(function (r) { return r.json().then(function (j) { if (r.ok) return location.reload(); er.textContent = j.error || C.w.net; b.disabled = false; }); }).catch(function () { er.textContent = C.w.net; b.disabled = false; }); }; }
})();
