// Phase 4.5: an independent, non-blocking presentation layer for live coaching.
const ns='http://www.w3.org/2000/svg';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const svg=(tag,attrs={})=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e};
const rect=(x,y,w,h)=>({x,y,w,h});
const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
// Prefer the immediate vicinity of the primary control; never cover a visible target if a clear placement exists.
export function placeCoachCard(anchor,holes,w,h,vw,vh){
 const margin=10,gap=14,limit=(x,y)=>rect(clamp(x,margin,Math.max(margin,vw-w-margin)),clamp(y,margin,Math.max(margin,vh-h-margin)),w,h);
 if(!anchor)return limit((vw-w)/2,(vh-h)/2);
 const a=anchor,cx=a.x+a.w/2,cy=a.y+a.h/2;
 const candidates=[limit(a.x-w-gap,cy-h/2),limit(a.x+a.w+gap,cy-h/2),limit(cx-w/2,a.y-h-gap),limit(cx-w/2,a.y+a.h+gap)];
 // Search additional clear spaces when the nearest positions are occupied by another focus region.
 for(const x of [margin,vw-w-margin,cx-w/2,...holes.flatMap(q=>[q.x-w-gap,q.x+q.w+gap])])for(const y of [margin,vh-h-margin,cy-h/2,...holes.flatMap(q=>[q.y-h-gap,q.y+q.h+gap])])candidates.push(limit(x,y));
 const score=b=>{let dx=Math.max(a.x-(b.x+b.w),b.x-(a.x+a.w),0),dy=Math.max(a.y-(b.y+b.h),b.y-(a.y+a.h),0);return holes.reduce((n,q)=>n+overlap(b,q),0)*1000+Math.hypot(dx,dy)*3+Math.hypot(b.x+w/2-cx,b.y+h/2-cy)*.2};
 return candidates.reduce((best,c)=>score(c)<score(best)?c:best);
}
export class CoachSpotlight{
 constructor(card){
  this.card=card;this.layer=svg('svg',{id:'coach-spotlight','aria-hidden':'true'});this.layer.style.display='none';
  this.mask=svg('mask',{id:'coach-spotlight-mask',maskUnits:'userSpaceOnUse'});const defs=svg('defs');defs.append(this.mask);
  this.shade=svg('rect',{fill:'rgba(0,0,0,.78)',mask:'url(#coach-spotlight-mask)'});this.outlines=svg('g');this.markers=svg('g');this.pointer=svg('path',{stroke:'#d5f99a','stroke-width':1.3,fill:'none'});this.layer.append(defs,this.shade,this.outlines,this.markers,this.pointer);document.body.append(this.layer);
  this.last=null;this.active=false;this.frame=0;this.tick=this.tick.bind(this);
 }
 show(model){this.last=model;if(!this.active){this.active=true;this.card.hidden=false;this.layer.style.display='block';this.tick()}}
 hide(){this.active=false;cancelAnimationFrame(this.frame);this.layer.style.display='none';this.card.hidden=true;this.last=null;this.card.removeAttribute('data-crowded');this.placement=null}
 tick(){if(!this.active)return;this.render();this.frame=requestAnimationFrame(this.tick)}
 render(){
  const m=this.last;if(!m)return;const vw=innerWidth,vh=innerHeight;
  // Utility drawers and modal keyboard settings remain usable; the overlay stays behind them.
  const holes=m.targets.map(t=>{if(!t?.el||!t.el.isConnected)return null;const r=t.el.getBoundingClientRect(),pad=t.pad??5;return {...rect(r.left-pad,r.top-pad,r.width+pad*2,r.height+pad*2),radius:t.radius??6,outline:t.outline!==false,el:t.el}}).filter(r=>r&&r.w>10&&r.h>10&&r.x+r.w>0&&r.y+r.h>0&&r.x<vw&&r.y<vh);
  const anchor=holes.find(q=>q.el===m.primary)||holes[0];
  const w=this.card.offsetWidth,h=this.card.offsetHeight;
  const prior=this.placement;let p=placeCoachCard(m.center?null:anchor,holes,w,h,vw,vh);
  // Keep the card still as numeric instructions change, provided the old location still fits.
  if(!m.center&&prior&&prior.primary===m.primary&&prior.vw===vw&&prior.vh===vh){const q=rect(prior.x,prior.y,w,h);if(q.x>=10&&q.y>=10&&q.x+w<=vw-10&&q.y+h<=vh-10&&!holes.some(r=>overlap(q,r)>1))p=q;}
  this.placement={...p,primary:m.primary,vw,vh};
  // Flag any crowded placement for testing; never silently resize the Performance controls.
  this.card.style.left=p.x+'px';this.card.style.top=p.y+'px';
  this.card.toggleAttribute('data-crowded',holes.some(q=>overlap(p,q)>1));
  const marker=m.marker, mr=marker?.el?.getBoundingClientRect();
  const key=JSON.stringify([vw,vh,holes.map(({x,y,w,h,radius,outline})=>[x,y,w,h,radius,outline]),p,marker?.kind,marker?.fraction,marker?.label,mr&&[mr.x,mr.y,mr.width,mr.height]]);
  if(key===this.key)return;this.key=key;
  this.layer.setAttribute('viewBox',`0 0 ${vw} ${vh}`);this.layer.setAttribute('width',vw);this.layer.setAttribute('height',vh);
  this.mask.setAttribute('x',0);this.mask.setAttribute('y',0);this.mask.setAttribute('width',vw);this.mask.setAttribute('height',vh);this.shade.setAttribute('width',vw);this.shade.setAttribute('height',vh);
  this.mask.replaceChildren(svg('rect',{width:vw,height:vh,fill:'white'}));this.outlines.replaceChildren();this.markers.replaceChildren();
  for(const q of holes){const attrs={x:q.x,y:q.y,width:q.w,height:q.h,rx:q.radius};this.mask.append(svg('rect',{...attrs,fill:'black'}));if(q.outline)this.outlines.append(svg('rect',{...attrs,fill:'none',stroke:'#d5f99a','stroke-width':1.5}))}
  if(mr&&Number.isFinite(marker.fraction)){
   const f=clamp(marker.fraction,0,1),c='#d5f99a';let x,y,d;
   if(marker.kind==='jog'){const cx=mr.left+mr.width/2,cy=mr.top+mr.height/2,r=mr.width*.435,dir=f>.5?1:-1;d=`M${cx} ${cy-r} A${r} ${r} 0 0 ${dir>0?1:0} ${cx+dir*r} ${cy} M${cx+dir*r-7} ${cy-dir*0-9} L${cx+dir*r} ${cy+3} L${cx+dir*r+7} ${cy-9}`;x=cx;y=cy;}
   else if(marker.kind==='vertical'){x=mr.left+mr.width/2;y=mr.top+mr.height*(1-f);d=`M${x-22} ${y}H${x+14} M${x-23} ${y}l-6 -4v8Z`;}
   else {x=mr.left+mr.width*f;y=marker.kind==='wave'?mr.top+2:mr.top+2;d=marker.kind==='wave'?`M${x} ${y}V${mr.bottom-2} M${x-4} ${y}h8l-4 6Z`:`M${x} ${y}V${mr.bottom-2} M${x-5} ${y}h10l-5 6Z`;}
   this.markers.append(svg('path',{d,stroke:c,'stroke-width':2,fill:'none','stroke-linejoin':'round'}));
   if(marker.label&&marker.kind==='vertical'){const t=svg('text',{x:x-29,y:y-7,'font-size':11,'font-weight':700,fill:c,'text-anchor':'end'});t.textContent=marker.label;this.markers.append(t);}
  }
  if(anchor&&!m.center&&!holes.some(q=>overlap(p,q)>1)){
   const ax=anchor.x+anchor.w/2,ay=anchor.y+anchor.h/2,px=clamp(ax,p.x+8,p.x+p.w-8),py=clamp(ay,p.y+8,p.y+p.h-8);let d='';
   if(p.x+p.w<=anchor.x){const y=clamp(ay,anchor.y+4,anchor.y+anchor.h-4);d=`M${p.x+p.w} ${py}L${anchor.x-3} ${y}`;}
   else if(p.x>=anchor.x+anchor.w){const y=clamp(ay,anchor.y+4,anchor.y+anchor.h-4);d=`M${p.x} ${py}L${anchor.x+anchor.w+3} ${y}`;}
   else if(p.y+p.h<=anchor.y)d=`M${px} ${p.y+p.h}L${clamp(ax,anchor.x+4,anchor.x+anchor.w-4)} ${anchor.y-3}`;
   else if(p.y>=anchor.y+anchor.h)d=`M${px} ${p.y}L${clamp(ax,anchor.x+4,anchor.x+anchor.w-4)} ${anchor.y+anchor.h+3}`;
   this.pointer.setAttribute('d',d);
  }else this.pointer.setAttribute('d','');
 }
}
