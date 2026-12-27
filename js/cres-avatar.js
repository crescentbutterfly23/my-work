/* <cres-avatar> — animated Cres mascot for the Crescent Butterfly chatbot.
   Usage: <script src="/js/cres-avatar.js"></script>  <cres-avatar state="idle"></cres-avatar>
   States: idle | listening | thinking | talking | happy | wink | surprised | confused | error | sleeping
   JS: el.state = 'thinking';  el.react('happy', 1600)  // plays a reaction then returns to previous state
*/
(()=>{
const F=Object.fromEntries(["smile","laugh","wink","wow","calm","think","talk1","talk2","talk3","blink1","blink2"].map(k=>[k,`/assets/cres/cres-${k}.svg?v=2`]));
const CSS=`
:host{display:inline-block;width:56px;aspect-ratio:1;position:relative;contain:layout paint;flex:none}
.wrap{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:var(--cres-bg,#fdf6e8)}
.wrap:not(.ok){background:url(/assets/cres/cres-256.jpg) center/cover}.wrap:not(.ok) .ring,.wrap:not(.ok) .fx{visibility:hidden}
.ring{position:absolute;inset:0;width:100%;height:100%}
.wrap::after{content:"";position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 0 max(2px,5.5%) var(--cres-paper,#f4ece2);pointer-events:none;z-index:2}
.body{position:absolute;left:4%;right:4%;top:6%;bottom:-6%;transform-origin:50% 100%;will-change:transform}
img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;opacity:0;transition:opacity var(--fade,.22s) ease}
img.on{opacity:1}
.fx{position:absolute;inset:0;pointer-events:none}
.fx>i{position:absolute;display:block;opacity:0;transform:scale(.3) rotate(-10deg);transform-origin:30% 100%;transition:opacity .25s ease,transform .35s cubic-bezier(.3,1.6,.5,1)}
.fx>i.on{opacity:1;transform:none}
.fx svg{width:100%;height:100%;display:block;overflow:visible}
.fx .q{right:7%;top:27%;width:12%;height:19%}.fx .ex{right:10%;top:26%;width:5.5%;height:21%}
.fx .burst{right:6%;top:30%;width:13%;height:21%}.fx .zzz{right:6%;top:22%;width:17%;height:20%}
.fx .q.on svg{animation:fxbob 1.6s ease-in-out infinite;transform-origin:50% 100%}
.fx .ex.on svg{animation:fxpop .5s cubic-bezier(.3,1.8,.5,1)}
.fx .burst.on svg{animation:fxburst .7s ease-in-out infinite;transform-origin:0 50%}
.fx .zzz.on svg{animation:fxzzz 3s ease-in-out infinite;transform-origin:0 100%}
:host([state=error]) .fx .ex.on svg{animation:fxshake .5s ease-in-out}
@keyframes fxbob{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(8deg) translateY(-6%)}}
@keyframes fxpop{0%{transform:scale(.4)}100%{transform:scale(1)}}
@keyframes fxshake{0%,100%{transform:rotate(0)}25%{transform:rotate(-14deg)}75%{transform:rotate(14deg)}}
@keyframes fxburst{0%,100%{transform:scale(1)}50%{transform:scale(1.14) translateX(4%)}}
@keyframes fxzzz{0%{transform:translate(-8%,10%) scale(.85);opacity:.4}50%{opacity:1}100%{transform:translate(6%,-8%) scale(1.05);opacity:.4}}
`;

const S=Math.sin,PI=Math.PI,clamp=x=>x<0?0:x>1?1:x,ease=x=>x*x*(3-2*x);
// each state's body pose over time: t = seconds overall (keeps loops continuous), e = seconds since the state began (for one-shot reactions)
const POSE={
 idle:(t)=>({y:-1.2*(.5-.5*Math.cos(t*2*PI/3.2)),sx:1+.012*S(t*2*PI/3.2),sy:1-.012*S(t*2*PI/3.2)}),
 listening:(t)=>({r:2*S(t*2*PI/2.4),y:-1.5-.6*S(t*2*PI/2.4)}),
 thinking:(t)=>({r:-4.5+1.5*S(t*2*PI/2.2),x:-1.5+.5*S(t*2*PI/2.2),y:-.8*(1+S(t*2*PI/2.2))}),
 confused:(t)=>({r:-4.5+1.5*S(t*2*PI/2.2),x:-1.5,y:-.6*(1+S(t*2*PI/2.2))}),
 talking:(t)=>({y:-1.4*Math.abs(S(t*2*PI/.9)),r:1.2*S(t*2*PI/.9)}),
 happy:(t,e)=>{const k=e<1.4?Math.abs(S(e*PI/.7)):0;return{y:-3.5*k,sx:1-.03*k,sy:1+.04*k}},
 wink:(t,e)=>{const k=e<.5?S(e*PI/.5):0;return{y:-3*k,sx:1+.08*k,sy:1+.08*k}},
 surprised:(t,e)=>{const k=e<.45?S(e*PI/.45):0;return{y:-4*k,sx:1+.1*k,sy:1+.1*k}},
 error:(t,e)=>{const k=e<.6?S(e*2*PI/.3)*(1-e/.6):0;return{x:4*k,r:3*k}},
 sleeping:(t)=>({r:-2+1*S(t*2*PI/4.5),y:2.5+.8*S(t*2*PI/4.5),sx:1+.01*S(t*2*PI/4.5),sy:1-.01*S(t*2*PI/4.5)})};
const Z={x:0,y:0,r:0,sx:1,sy:1};
const pose=(n,t,e)=>Object.assign({},Z,(POSE[n]||POSE.idle)(t,e));
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const FX={thinking:'q',confused:'q',surprised:'ex',error:'ex',happy:'burst',wink:'burst',sleeping:'zzz'};const BASE={idle:'smile',listening:'smile',thinking:'think',talking:'laugh',happy:'laugh',wink:'wink',surprised:'wow',confused:'think',error:'think',sleeping:'calm'};
class Cres extends HTMLElement{
  static get observedAttributes(){return['state']}
  constructor(){super();const r=this.attachShadow({mode:'open'});
    r.innerHTML=`<style>${CSS}</style><div class="wrap" part="frame"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><defs><mask id="cm"><rect width="100" height="100" fill="#fff"/><circle cx="57" cy="46" r="44" fill="#000"/></mask></defs><circle cx="50" cy="50" r="51" fill="#c5142e" mask="url(#cm)"/></svg><div class="body">${Object.keys(F).map(k=>`<img data-k="${k}" src="${F[k]}" alt="">`).join('')}</div><div class="fx"><i class="q"><svg viewBox="0 0 45.08 70.01" aria-hidden="true"><g id="Layer_1-2" data-name="Layer 1"> <path fill="#271b17" d="M13.81,47.68c0-7.03,4.09-11.4,10.33-15.1,3.33-1.99,7.35-4.08,7.35-9.21,0-4.46-3.88-7.79-9.29-7.79-6.59,0-10.68,2.9-10.68,9.93,0,.13-.01.84-.03,1.61-.02,1.05-1.01,1.82-2.03,1.58l-7.78-1.81C.67,26.65-.03,25.75,0,24.72c.02-.61.04-1.18.04-1.31C.04,6.99,10.68,0,23.1,0c11.72,0,21.98,8.26,21.98,21.84,0,9.78-5.48,14.44-10.12,17.76-4.09,3.04-8.04,5.79-8.04,9.97,0,.54.06,1.15.16,1.78.15.91-.53,1.73-1.45,1.73h-9.82c-.88,0-1.63-.65-1.74-1.52-.16-1.23-.26-2.57-.26-3.9ZM13.53,62.87c0-3.81,3.4-6.94,7.49-6.94s7.49,3.05,7.49,7.07c0,3.81-3.26,7-7.35,7s-7.63-3.26-7.63-7.14Z"/> </g></svg></i><i class="ex"><svg viewBox="0 0 16.56 69.56" aria-hidden="true"><g id="Layer_1-2" data-name="Layer 1"> <path fill="#c72335" d="M0,61.58c0-4.14,3.76-7.59,8.36-7.59,4.29,0,8.2,3.45,8.2,7.59,0,4.45-3.68,7.97-8.2,7.97s-8.36-3.53-8.36-7.97ZM1.15,5.87v-2.76C1.15,1.39,2.54,0,4.26,0h8.05c1.72,0,3.11,1.39,3.11,3.11v2.84c0,2.52-.11,5.04-.33,7.56l-3.01,34.04c-.06.7-.64,1.23-1.34,1.23h-4.82c-.7,0-1.28-.53-1.34-1.23L1.5,13.59c-.23-2.57-.35-5.15-.35-7.72Z"/> </g></svg></i><i class="burst"><svg viewBox="0 0 49.04 79.11" aria-hidden="true"><g id="Layer_1-2" data-name="Layer 1"> <g> <path fill="#c92837" d="M.15,33.02L18.28.97c.56-1.01,1.88-1.28,2.79-.58l9.22,7.09c.91.7.98,2.05.16,2.84L4.6,35.11c-.67.64-1.71.7-2.44.13l-1.97-1.52S0,33.58,0,33.41c0-.13.15-.39.15-.39Z"/> <path fill="#c92837" d="M9.5,43.81l34.03-14.08c1.06-.45,2.27.15,2.55,1.26l2.9,11.26c.29,1.11-.49,2.22-1.63,2.34l-35.63,3.61c-.92.09-1.78-.5-2.01-1.4l-.62-2.41s-.05-.23.05-.36c.08-.11.36-.22.36-.22Z"/> <path fill="#c92837" d="M12.34,59.34l30.14,7.56c.94.23,1.46,1.24,1.1,2.14l-3.7,9.09c-.37.9-1.44,1.26-2.28.76l-25.96-15.46c-.67-.4-.95-1.23-.66-1.96l.79-1.95s.08-.18.21-.22c.11-.03.35.03.35.03Z"/> </g> </g></svg></i><i class="zzz"><svg viewBox="0 0 47.77 54.68" aria-hidden="true"><g id="Layer_1-2" data-name="Layer 1"> <g> <path fill="#c32236" d="M20.27,10.97l.03-.04c-3.07-2.36-6.16-4.74-9.23-7.11-.55-.43-.66-1.22-.23-1.78l1.19-1.55c.43-.55,1.22-.66,1.78-.23l13.25,10.2c.55.43.66,1.22.23,1.78l-1.67,2.17c-.22.28-.55.46-.9.49-5.85.48-11.71.95-17.57,1.43l-.03.04c3.28,2.53,6.57,5.06,9.85,7.59.55.43.66,1.22.23,1.78l-1.19,1.55c-.43.55-1.22.66-1.78.23L.49,16.93c-.55-.43-.66-1.22-.23-1.78l1.63-2.11c.22-.28.54-.46.89-.49,5.83-.53,11.66-1.06,17.49-1.59Z"/> <path fill="#c32236" d="M27.84,25.85c-.79-.89-1.59-1.78-2.38-2.68-.47-.52-.42-1.32.1-1.79l1.23-1.1c.52-.47,1.32-.42,1.79.1l8.07,9.06c.47.52.42,1.32-.1,1.79l-1.54,1.37c-.28.25-.65.36-1.02.31-2.36-.33-4.7-.66-7.06-.99-1.17-.16-1.91,1.22-1.12,2.1.99,1.11,1.97,2.21,2.96,3.32.47.52.42,1.33-.1,1.79l-1.24,1.1c-.52.47-1.32.42-1.79-.1l-8.63-9.7c-.47-.52-.42-1.32.1-1.79l1.54-1.37c.28-.25.65-.36,1.02-.31,2.36.33,4.7.65,7.05.97,1.17.16,1.91-1.21,1.12-2.09Z"/> <path fill="#c32236" d="M39.37,40.3c-.65-1-1.31-1.99-1.96-2.99-.38-.58-.22-1.37.36-1.75l1.38-.91c.58-.38,1.37-.22,1.75.36l6.66,10.13c.38.58.22,1.37-.36,1.75l-1.72,1.13c-.31.2-.7.26-1.05.16-2.28-.67-4.55-1.34-6.83-2-1.13-.33-2.06.93-1.42,1.91.81,1.24,1.62,2.47,2.44,3.71.38.58.22,1.37-.36,1.76l-1.38.91c-.58.38-1.37.22-1.75-.36l-7.12-10.84c-.38-.58-.22-1.37.36-1.75l1.72-1.13c.31-.2.7-.26,1.05-.16,2.28.67,4.55,1.33,6.82,1.99,1.13.33,2.06-.92,1.42-1.91Z"/> </g> </g></svg></i></div></div>`;
    this.imgs={};r.querySelectorAll('img').forEach(i=>this.imgs[i.dataset.k]=i);
    // the still picture of him shows until his face has loaded; a face that fails to load is asked for again
    const wrap=r.querySelector('.wrap'),smile=this.imgs.smile,ok=()=>smile.naturalWidth&&wrap.classList.add('ok');smile.addEventListener('load',ok);if(smile.complete)ok();
    r.querySelectorAll('img').forEach(i=>{let n=0;i.addEventListener('error',()=>{if(n<4)setTimeout(()=>{i.src=F[i.dataset.k]+'&r='+n},1500*2**n++)})});this.t=[];this.bodyEl=r.querySelector('.body');this.cur='idle';this.from=null;this.since=performance.now()/1000;this.last={...Z};this.room=0;this.fxk=null;}
  connectedCallback(){this.loop();if(!this.hasAttribute('state'))this.setAttribute('state','idle');this.setAttribute('role','img');this.setAttribute('aria-label','Cres');this.apply()}
  disconnectedCallback(){this.clear();cancelAnimationFrame(this.raf)}
  loop(){const tick=now=>{this.raf=requestAnimationFrame(tick);const t=now/1000;
    if(RM.matches){this.bodyEl.style.transform='';return}
    let p=pose(this.cur,t,t-this.since);
    if(this.from){const w=ease(clamp((t-this.since)/.45));const q=this.from;for(const k in p)p[k]=q[k]+(p[k]-q[k])*w;if(w>=1)this.from=null}
    this.raw={...p};this.room+=((this.fxk?1:0)-this.room)*.12;const g=ease(clamp(this.room));p.x-=7*g;p.sx*=1-.18*g;p.sy*=1-.18*g;
    this.last=p;
    this.bodyEl.style.transform=`translate(${p.x}%,${p.y}%) rotate(${p.r}deg) scale(${p.sx},${p.sy})`};cancelAnimationFrame(this.raf);this.raf=requestAnimationFrame(tick)}
  attributeChangedCallback(){this.isConnected&&this.apply()}
  get state(){return this.getAttribute('state')} set state(v){this.setAttribute('state',v)}
  react(s,ms=1500){const prev=this._rest||this.state;clearTimeout(this._r);this._rest=prev;this.state=s;
    this._r=setTimeout(()=>{this._rest=null;this.state=prev},ms)}
  show(k,f){this.bodyEl.style.setProperty('--fade',(f??.3)+'s');for(const n in this.imgs)this.imgs[n].classList.toggle('on',n===k)}
  clear(){this.t.forEach(clearTimeout);this.t.forEach(clearInterval);this.t=[]}
  blink(){const q=[['blink1',55],['blink2',75],['blink1',55],['smile',0]];let d=0;for(const [k,ms] of q){this.later(()=>this.show(k,0),d);d+=ms}}
  fx(k){this.fxk=k||null;this.shadowRoot.querySelectorAll('.fx>i').forEach(i=>i.classList.toggle('on',!!k&&i.classList.contains(k)))}
  later(f,ms){this.t.push(setTimeout(f,ms))}
  apply(){const s=this.state in BASE?this.state:'idle';const now=performance.now()/1000;if(s!==this.cur){this.from={...(this.raw||this.last)};this.cur=s;this.since=now}this.clear();this.show(BASE[s]);this.fx(FX[s]);
    const rnd=(a,b)=>a+Math.random()*(b-a);
    if(s==='idle'||s==='listening'){ // blink + occasional little smile/wink
      const loop=()=>{this.later(()=>{const r=Math.random();
        if(r<.75){this.blink()}
        else if(r<.9){this.show('wink');this.later(()=>this.show('smile'),600)}
        else{this.show('laugh');this.later(()=>this.show('smile'),900)}
        loop()},rnd(2600,5200))};loop()}
    if(s==='talking'){ // mouth steps through in-between shapes on the same face, so it never jumps
      let lv=0;const L=['smile','talk1','talk2','talk3'];
      const flap=()=>{let n=lv+(Math.random()<.55?1:-1)*(Math.random()<.25?2:1);n=Math.max(0,Math.min(3,n));if(n===lv)n=lv?lv-1:1;lv=n;this.show(L[lv],0);this.later(flap,rnd(70,120))};flap();const bl=()=>this.later(()=>{this.blink();bl()},rnd(2500,4500));bl()}
    if(s==='thinking'){const loop=()=>{this.later(()=>{this.show('wow');this.fx('ex');this.later(()=>{this.show('think');this.fx('q')},700);loop()},rnd(3000,5000))};loop()}
    if(s==='sleeping'){const loop=()=>{this.later(()=>{this.show('smile');this.later(()=>this.show('calm'),500);loop()},rnd(7000,12000))};loop()}
  }
}
customElements.get('cres-avatar')||customElements.define('cres-avatar',Cres);
})();
