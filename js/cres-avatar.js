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
.ring{position:absolute;inset:5%;width:90%;height:90%}
.body{position:absolute;left:4%;right:4%;top:6%;bottom:-6%;transform-origin:50% 90%;will-change:transform}
img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;opacity:0;transition:opacity var(--fade,.22s) ease}
img.on{opacity:1}
.z{position:absolute;right:6%;top:4%;font:700 12px/1 system-ui;color:#254609;opacity:0;pointer-events:none}
:host([state=sleeping]) .z{animation:z 3s ease-in-out infinite}
@keyframes z{0%{opacity:0;transform:translate(0,6px) scale(.7)}30%{opacity:.8}100%{opacity:0;transform:translate(6px,-10px) scale(1.1)}}
`;

const S=Math.sin,PI=Math.PI,clamp=x=>x<0?0:x>1?1:x,ease=x=>x*x*(3-2*x);
// each state's body pose over time: t = seconds overall (keeps loops continuous), e = seconds since the state began (for one-shot reactions)
const POSE={
 idle:(t)=>({y:-1.2*(.5-.5*Math.cos(t*2*PI/3.2)),sx:1+.012*S(t*2*PI/3.2),sy:1-.012*S(t*2*PI/3.2)}),
 listening:(t)=>({r:2*S(t*2*PI/2.4),y:-1.5-.6*S(t*2*PI/2.4)}),
 thinking:(t)=>({r:-4.5+1.5*S(t*2*PI/2.2),x:-1.5+.5*S(t*2*PI/2.2),y:-.8*(1+S(t*2*PI/2.2))}),
 confused:(t)=>({r:-4.5+1.5*S(t*2*PI/2.2),x:-1.5,y:-.6*(1+S(t*2*PI/2.2))}),
 talking:(t)=>({y:-1.4*Math.abs(S(t*2*PI/.9)),r:1.2*S(t*2*PI/.9)}),
 happy:(t,e)=>{const k=e<1.4?Math.abs(S(e*PI/.7)):0;return{y:-8*k,sx:1-.04*k,sy:1+.05*k}},
 wink:(t,e)=>{const k=e<.5?S(e*PI/.5):0;return{y:-3*k,sx:1+.08*k,sy:1+.08*k}},
 surprised:(t,e)=>{const k=e<.45?S(e*PI/.45):0;return{y:-4*k,sx:1+.1*k,sy:1+.1*k}},
 error:(t,e)=>{const k=e<.6?S(e*2*PI/.3)*(1-e/.6):0;return{x:4*k,r:3*k}},
 sleeping:(t)=>({r:-2+1*S(t*2*PI/4.5),y:2.5+.8*S(t*2*PI/4.5),sx:1+.01*S(t*2*PI/4.5),sy:1-.01*S(t*2*PI/4.5)})};
const Z={x:0,y:0,r:0,sx:1,sy:1};
const pose=(n,t,e)=>Object.assign({},Z,(POSE[n]||POSE.idle)(t,e));
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const BASE={idle:'smile',listening:'smile',thinking:'think',talking:'laugh',happy:'laugh',wink:'wink',surprised:'wow',confused:'think',error:'think',sleeping:'calm'};
class Cres extends HTMLElement{
  static get observedAttributes(){return['state']}
  constructor(){super();const r=this.attachShadow({mode:'open'});
    r.innerHTML=`<style>${CSS}</style><div class="wrap" part="frame"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4a46 46 0 1 0 44 60 38 38 0 1 1-44-52z" fill="#c8102e"/></svg><div class="body">${Object.keys(F).map(k=>`<img data-k="${k}" src="${F[k]}" alt="">`).join('')}</div><span class="z">z</span></div>`;
    this.imgs={};r.querySelectorAll('img').forEach(i=>this.imgs[i.dataset.k]=i);this.t=[];this.bodyEl=r.querySelector('.body');this.cur='idle';this.from=null;this.since=performance.now()/1000;this.last={...Z};}
  connectedCallback(){this.loop();if(!this.hasAttribute('state'))this.setAttribute('state','idle');this.setAttribute('role','img');this.setAttribute('aria-label','Cres');this.apply()}
  disconnectedCallback(){this.clear();cancelAnimationFrame(this.raf)}
  loop(){const tick=now=>{this.raf=requestAnimationFrame(tick);const t=now/1000;
    if(RM.matches){this.bodyEl.style.transform='';return}
    let p=pose(this.cur,t,t-this.since);
    if(this.from){const w=ease(clamp((t-this.since)/.45));const q=this.from;for(const k in p)p[k]=q[k]+(p[k]-q[k])*w;if(w>=1)this.from=null}
    this.last=p;
    this.bodyEl.style.transform=`translate(${p.x}%,${p.y}%) rotate(${p.r}deg) scale(${p.sx},${p.sy})`};cancelAnimationFrame(this.raf);this.raf=requestAnimationFrame(tick)}
  attributeChangedCallback(){this.isConnected&&this.apply()}
  get state(){return this.getAttribute('state')} set state(v){this.setAttribute('state',v)}
  react(s,ms=1500){const prev=this._rest||this.state;clearTimeout(this._r);this._rest=prev;this.state=s;
    this._r=setTimeout(()=>{this._rest=null;this.state=prev},ms)}
  show(k,f){this.bodyEl.style.setProperty('--fade',(f??.3)+'s');for(const n in this.imgs)this.imgs[n].classList.toggle('on',n===k)}
  clear(){this.t.forEach(clearTimeout);this.t.forEach(clearInterval);this.t=[]}
  blink(){const q=[['blink1',55],['blink2',75],['blink1',55],['smile',0]];let d=0;for(const [k,ms] of q){this.later(()=>this.show(k,0),d);d+=ms}}
  later(f,ms){this.t.push(setTimeout(f,ms))}
  apply(){const s=this.state in BASE?this.state:'idle';const now=performance.now()/1000;if(s!==this.cur){this.from={...this.last};this.cur=s;this.since=now}this.clear();this.show(BASE[s]);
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
    if(s==='thinking'){const loop=()=>{this.later(()=>{this.show('wow');this.later(()=>this.show('think'),700);loop()},rnd(3000,5000))};loop()}
    if(s==='sleeping'){const loop=()=>{this.later(()=>{this.show('smile');this.later(()=>this.show('calm'),500);loop()},rnd(7000,12000))};loop()}
  }
}
customElements.get('cres-avatar')||customElements.define('cres-avatar',Cres);
})();
