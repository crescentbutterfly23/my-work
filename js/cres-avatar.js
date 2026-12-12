/* <cres-avatar> — animated Cres mascot for the Crescent Butterfly chatbot.
   Usage: <script src="/js/cres-avatar.js"></script>  <cres-avatar state="idle"></cres-avatar>
   States: idle | listening | thinking | talking | happy | wink | surprised | confused | error | sleeping
   JS: el.state = 'thinking';  el.react('happy', 1600)  // plays a reaction then returns to previous state
*/
(()=>{
const F=Object.fromEntries(["smile","laugh","wink","wow","calm","think"].map(k=>[k,`/assets/cres/cres-${k}.svg?v=1`]));
const CSS=`
:host{display:inline-block;width:56px;aspect-ratio:1;position:relative;contain:layout paint;flex:none}
.wrap{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:var(--cres-bg,#fdf6e8)}
.ring{position:absolute;inset:5%;width:90%;height:90%}
.body{position:absolute;left:4%;right:4%;top:6%;bottom:-6%;transform-origin:50% 90%;will-change:transform}
img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;opacity:0;transition:opacity .14s ease}
img.on{opacity:1}
:host([state=talking]) img{transition:none}
.z{position:absolute;right:6%;top:4%;font:700 12px/1 system-ui;color:#254609;opacity:0;pointer-events:none}
:host([state=sleeping]) .z{animation:z 3s ease-in-out infinite}
@keyframes z{0%{opacity:0;transform:translate(0,6px) scale(.7)}30%{opacity:.8}100%{opacity:0;transform:translate(6px,-10px) scale(1.1)}}
@keyframes breathe{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-1.5%) scale(1.012,.988)}}
@keyframes lean{0%,100%{transform:rotate(-2deg) translateY(-1%)}50%{transform:rotate(2deg) translateY(-2%)}}
@keyframes ponder{0%,100%{transform:rotate(-6deg) translateX(-2%)}50%{transform:rotate(-3deg) translateX(-1%) translateY(-1.5%)}}
@keyframes chatter{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-2.5%) rotate(-1.5deg)}75%{transform:translateY(-1%) rotate(1.5deg)}}
@keyframes hop{0%,100%{transform:translateY(0) scale(1)}15%{transform:translateY(2%) scale(1.06,.94)}40%{transform:translateY(-9%) scale(.96,1.05)}65%{transform:translateY(0) scale(1.04,.96)}}
@keyframes pop{0%{transform:scale(1)}25%{transform:scale(1.12) translateY(-4%)}55%{transform:scale(.97)}100%{transform:scale(1)}}
@keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4%) rotate(-3deg)}40%,80%{transform:translateX(4%) rotate(3deg)}}
@keyframes doze{0%,100%{transform:rotate(-3deg) translateY(2%)}50%{transform:rotate(-1deg) translateY(3.5%) scale(1.015,.985)}}
:host([state=idle]) .body{animation:breathe 3.2s ease-in-out infinite}
:host([state=listening]) .body{animation:lean 2.4s ease-in-out infinite}
:host([state=thinking]) .body,:host([state=confused]) .body{animation:ponder 2.2s ease-in-out infinite}
:host([state=talking]) .body{animation:chatter .5s ease-in-out infinite}
:host([state=happy]) .body{animation:hop .7s ease-in-out 2}
:host([state=wink]) .body{animation:pop .5s ease-out}
:host([state=surprised]) .body{animation:pop .45s ease-out}
:host([state=error]) .body{animation:shake .5s ease-in-out}
:host([state=sleeping]) .body{animation:doze 4.5s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.body{animation:none!important}}`;
const BASE={idle:'smile',listening:'smile',thinking:'think',talking:'laugh',happy:'laugh',wink:'wink',surprised:'wow',confused:'think',error:'think',sleeping:'calm'};
class Cres extends HTMLElement{
  static get observedAttributes(){return['state']}
  constructor(){super();const r=this.attachShadow({mode:'open'});
    r.innerHTML=`<style>${CSS}</style><div class="wrap" part="frame"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4a46 46 0 1 0 44 60 38 38 0 1 1-44-52z" fill="#c8102e"/></svg><div class="body">${Object.keys(F).map(k=>`<img data-k="${k}" src="${F[k]}" alt="">`).join('')}</div><span class="z">z</span></div>`;
    this.imgs={};r.querySelectorAll('img').forEach(i=>this.imgs[i.dataset.k]=i);this.t=[];}
  connectedCallback(){if(!this.hasAttribute('state'))this.setAttribute('state','idle');this.setAttribute('role','img');this.setAttribute('aria-label','Cres');this.apply()}
  disconnectedCallback(){this.clear()}
  attributeChangedCallback(){this.isConnected&&this.apply()}
  get state(){return this.getAttribute('state')} set state(v){this.setAttribute('state',v)}
  react(s,ms=1500){const prev=this._rest||this.state;clearTimeout(this._r);this._rest=prev;this.state=s;
    this._r=setTimeout(()=>{this._rest=null;this.state=prev},ms)}
  show(k){for(const n in this.imgs)this.imgs[n].classList.toggle('on',n===k)}
  clear(){this.t.forEach(clearTimeout);this.t.forEach(clearInterval);this.t=[]}
  later(f,ms){this.t.push(setTimeout(f,ms))}
  apply(){const s=this.state in BASE?this.state:'idle';this.clear();this.show(BASE[s]);
    const rnd=(a,b)=>a+Math.random()*(b-a);
    if(s==='idle'||s==='listening'){ // blink + occasional little smile/wink
      const loop=()=>{this.later(()=>{const r=Math.random();
        if(r<.75){this.show('calm');this.later(()=>this.show('smile'),140)}
        else if(r<.9){this.show('wink');this.later(()=>this.show('smile'),600)}
        else{this.show('laugh');this.later(()=>this.show('smile'),900)}
        loop()},rnd(2600,5200))};loop()}
    if(s==='talking'){ // mouth flaps: open/closed at speech-ish rhythm
      const flap=()=>{this.show(this.imgs.laugh.classList.contains('on')?'smile':'laugh');this.later(flap,rnd(110,240))};flap()}
    if(s==='thinking'){const loop=()=>{this.later(()=>{this.show('wow');this.later(()=>this.show('think'),700);loop()},rnd(3000,5000))};loop()}
    if(s==='sleeping'){const loop=()=>{this.later(()=>{this.show('smile');this.later(()=>this.show('calm'),500);loop()},rnd(7000,12000))};loop()}
  }
}
customElements.get('cres-avatar')||customElements.define('cres-avatar',Cres);
})();
