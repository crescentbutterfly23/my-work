/* Holographic foil in a brand's colour, drawn with the graphics chip. One hidden drawing surface serves every foil on the page.
   The brand's mark is pressed into it; small facets each split the light at their own angle, so colours travel as the
   finger, the page or the phone moves. Where there's no graphics support it falls back to a plain foil that still scratches. */
window.cbHolo = (() => {
  const V = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', FS = `precision highp float;uniform vec2 R,T,O;uniform vec3 B;uniform float t,K;uniform sampler2D E;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031+.137);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n+7.3));}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
vec3 sp(float w){w=fract(w);vec3 c=clamp(abs(mod(w*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);return c*c*(3.-2.*c);}
float soft(vec2 r){return smoothstep(.34,0.,abs(r.x*.8+r.y*.6-.16))*.95+smoothstep(.13,0.,abs(r.x*.8+r.y*.6+.42))*.6;}
void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/K,s=R/K,c=(p-s*.5)/220.;p+=O;
 vec2 e=vec2(1.3/170.,0.),u=p/170.;float hx=texture2D(E,u+e.xy).r-texture2D(E,u-e.xy).r,hy=texture2D(E,u+e.yx).r-texture2D(E,u-e.yx).r,m=texture2D(E,u).r;
 vec2 wv=vec2(ns(p/46.+3.)-.5,ns(p/46.+31.)-.5)*.34;
 vec2 n=wv+vec2(hx,hy)*.9,l=T*1.15+c*.7,r=l+n*1.25;
 /* flecks: tiny flakes that each flash at one angle */
 vec2 g=p/5.,ig=floor(g+.5*vec2(mod(floor(g.y),2.),0.)),rn=h2(ig+5.);float an=rn.x*6.283;vec2 gd=vec2(cos(an),sin(an)),fq=fract(g+.5*vec2(mod(floor(g.y),2.),0.))-.5-(rn.yx-.5)*.5;
 float fl=smoothstep(.09,.03,dot(fq,fq))*pow(.5+.5*cos(dot(l+n,gd)*9.+rn.y*6.283),14.);
 float env=soft(r)+soft(r.yx*vec2(-1.,1.)+.33)*.3;
 /* the light splits along slow curved bands that slide as things move */
 float ph=dot(l+n*.6,vec2(.8,.6))*1.5+dot(c,vec2(.7,-.35))*.9+ns(p/90.)*.55;vec3 rb=mix(sp(ph),vec3(1.),.22);
 float band=smoothstep(.15,.95,.5+.5*cos(dot(l+n*.8,vec2(.6,-.8))*4.+c.x*2.2+ns(p/70.+9.)*2.6));
 float br=ns(vec2(dot(p,vec2(.94,.34))*.05,dot(p,vec2(-.34,.94))*1.5));
 float lum=dot(B,vec3(.3,.59,.11));vec3 deep=B*mix(vec3(.5),B,.55)*(.62+.3*lum),lite=mix(B,vec3(1.),.6);
 vec3 col=mix(deep,B,.5+.28*br+.35*env);
 col=mix(col,mix(col,lite,.35)*(.42+rb*.95),band*(.5+.12*lum));
 col=mix(col,lite,env*.5);col+=pow(clamp(env,0.,1.),4.)*.2;
 col=mix(col,mix(sp(ph+rn.y),vec3(1.),.45),fl*(.35+.5*band));
 col+=(hx*.8+hy*.6)*-.42;col*=mix(.92,1.05,m);
 gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;
  let gl = null, cv, P, U = {}, tried = false, list = [], raf = 0, T = [0, 0], G = [0, 0], last = 0, seen, texs = new Map; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  function start() { if (tried) return; tried = true; try { cv = document.createElement('canvas'); gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false }); if (!gl) return; const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, V)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'a'), 2, gl.FLOAT, false, 0, 0); for (const k of 'RTBtKEO') U[k] = gl.getUniformLocation(P, k);
      cv.addEventListener('webglcontextlost', () => { gl = null; }); } catch (e) { console.warn('foil', e.message); gl = null; }
    const move = (e) => { G = [(e.clientX / innerWidth - .5) * 1.5, (e.clientY / innerHeight - .5) * 1.5]; wake(); }; addEventListener('pointermove', move, { passive: true }); addEventListener('scroll', wake, { passive: true });
    addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; G = [Math.max(-1, Math.min(1, e.gamma / 32)), Math.max(-1, Math.min(1, (e.beta - 40) / 32))]; }, { passive: true });
    seen = 'IntersectionObserver' in window ? new IntersectionObserver((x) => x.forEach((i) => { const f = list.find((y) => y.c === i.target); if (f) f.vis = i.isIntersecting; if (i.isIntersecting) wake(); })) : null; }
  /* the brand's own mark, by its shape: the file itself, unturned and undistorted, in staggered rows */
  const pics = new Map, load = (u) => { if (!pics.has(u)) pics.set(u, new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; })); return pics.get(u); };
  function tex(url) { if (texs.has(url)) return texs.get(url).t; const t = gl.createTexture(), e = { t }; texs.set(url, e); const c = document.createElement('canvas'), Q = 512; c.width = c.height = Q; const x = c.getContext('2d'); const put = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }; x.fillStyle = '#000'; x.fillRect(0, 0, Q, Q); put();
    e.done = url ? load(url).then((i) => { if (!i || !gl) return; const k = Math.min(Q * .66 / i.naturalWidth, Q * .37 / i.naturalHeight), w = i.naturalWidth * k, h = i.naturalHeight * k, m = document.createElement('canvas'), y = m.getContext('2d'); m.width = Math.ceil(w); m.height = Math.ceil(h); y.drawImage(i, 0, 0, w, h); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fff'; y.fillRect(0, 0, w, h); x.filter = 'blur(1.4px)';
      for (const [a, b] of [[.5, .25], [0, .75], [1, .75]]) x.drawImage(m, a * Q - w / 2, b * Q - h / 2); try { put(); list.forEach((f) => { f.drawn = 0; }); wake(); } catch (z) {} }) : Promise.resolve(); return t; }
  function paint(f) { const { c, g, W, H, k, o } = f; g.globalCompositeOperation = 'source-over'; if (gl) { if (cv.width < c.width || cv.height < c.height) { cv.width = Math.max(cv.width, c.width); cv.height = Math.max(cv.height, c.height); } const r = o.still ? [.12, -.18] : T, b = c.getBoundingClientRect(), y = o.still ? 0 : (b.top + H / 2) / innerHeight - .5;
      gl.viewport(0, 0, c.width, c.height); gl.uniform2f(U.R, c.width, c.height); gl.uniform1f(U.K, k); gl.uniform2f(U.O, ...(o.at || [0, 0])); gl.uniform2f(U.T, r[0], r[1] - y * .9); gl.uniform3fv(U.B, rgb(o.base)); gl.bindTexture(gl.TEXTURE_2D, tex(o.mark || '')); gl.drawArrays(gl.TRIANGLES, 0, 3); g.drawImage(cv, 0, cv.height - c.height, c.width, c.height, 0, 0, c.width, c.height); }
    else { g.fillStyle = o.base; g.fillRect(0, 0, c.width, c.height); const l = g.createLinearGradient(0, 0, c.width, c.height); l.addColorStop(.2, '#fff0'); l.addColorStop(.45, '#ffffff70'); l.addColorStop(.7, '#fff0'); g.fillStyle = l; g.fillRect(0, 0, c.width, c.height); }
    if (f.top) g.drawImage(f.top, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(f.cut, 0, 0); f.drawn = 1; }
  function frame(now) { raf = 0; if (now - last > 28) { last = now; const s = now / 1000, a = calm ? G : [G[0] + Math.sin(s * .7) * .34, G[1] + Math.cos(s * .53) * .26]; T = [T[0] + (a[0] - T[0]) * .09, T[1] + (a[1] - T[1]) * .09]; list = list.filter((f) => f.c.isConnected); for (const f of list) if (f.vis && !(f.o.still && f.drawn)) paint(f); } if (!document.hidden && list.some((f) => f.vis && !f.o.still)) raf = requestAnimationFrame(frame); }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); } document.addEventListener('visibilitychange', wake);
  /* o: at [x, y] where this piece sits in a bigger sheet, so the pattern runs on; base, ink (colours), mark (address of the brand's own transparent logo file), top(g, W, H) draws words on the foil, cut [[x, y, w, h]] already open, still, done() makes it scratchable */
  function make(box, o) { start(); const c = document.createElement('canvas'), W = box.clientWidth, H = box.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!W || !H) return () => {}; const mk = () => { const x = document.createElement('canvas'); x.width = Math.round(W * k); x.height = Math.round(H * k); x.g = x.getContext('2d'); x.g.scale(k, k); return x; };
    c.width = Math.round(W * k); c.height = Math.round(H * k); box.append(c); const f = { c, g: c.getContext('2d'), W, H, k, o, vis: true, drawn: 0, cut: mk(), top: o.top ? mk() : null }; if (f.top) o.top(f.top.g, W, H); for (const q of o.cut || []) f.cut.g.fillRect(...q); list.push(f); paint(f); if (seen) seen.observe(c); wake();
    if (!o.done) { c.setAttribute('aria-hidden', 'true'); c.style.pointerEvents = 'none'; return () => {}; }
    const R = Math.max(14, Math.min(W, H) * .17), N = 12, hit = new Set; let on = false, p = null, end = false; const x = f.cut.g; x.lineCap = x.lineJoin = 'round'; const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const finish = () => { if (end) return; end = true; c.classList.add('go'); setTimeout(() => { c.remove(); }, 550); o.done(); };
    const rub = (q) => { x.lineWidth = R * 2; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0] + .1, q[1]); x.stroke(); for (let i = 0; i < 5; i++) { const a = Math.random() * 6.3, d = R * (.85 + Math.random() * .4); x.beginPath(); x.arc(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d, 1 + Math.random() * 2.4, 0, 7); x.fill(); }
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (R / 2))); for (let s = 0; s <= n; s++) { const X = p[0] + (q[0] - p[0]) * s / n, Y = p[1] + (q[1] - p[1]) * s / n; for (let i = 0; i < N * N; i++) if (Math.hypot((i % N + .5) * W / N - X, ((i / N | 0) + .5) * H / N - Y) < R) hit.add(i); } p = q; if (calm || !gl) paint(f); if (hit.size > N * N * .5) finish(); };
    c.addEventListener('pointerdown', (e) => { on = true; p = at(e); try { c.setPointerCapture(e.pointerId); } catch (z) {} rub(p); }); c.addEventListener('pointermove', (e) => { if (on && !end) rub(at(e)); }); for (const z of ['pointerup', 'pointercancel']) c.addEventListener(z, () => { on = false; });
    c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', o.label || 'Reveal'); c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finish(); } }); return finish; }
  /* the pressed-in mark is a picture that takes a moment to load: wait for it before taking a still */
  const ready = async (mark) => { start(); if (!gl) return; tex(mark || ''); await texs.get(mark || '').done; };
  /* a picture of the foil for a drawing: w by h, k times as sharp */
  const still = (w, h, k, o) => { start(); const c = document.createElement('canvas'), u = document.createElement('canvas'); c.width = u.width = Math.round(w * k); c.height = u.height = Math.round(h * k); paint({ c, g: c.getContext('2d'), W: w, H: h, k, o: { ...o, still: 1 }, cut: u, top: null }); return c; };
  return { make, ready, still, ok: () => !!gl };
})();
