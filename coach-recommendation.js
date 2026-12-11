// Phase 4.2: deterministic, read-only beat-aligned transition proposals.
// Track times are source seconds; durations are wall-clock seconds. No phrase/key inference.
const validGrid=g=>g&&Number.isFinite(g.bpm)&&g.bpm>=30&&g.bpm<=300&&Number.isFinite(g.anchor);
const unavailable=(code,message)=>({status:'unavailable',code,message});
const gridAtOrAfter=(t,g)=>g.anchor+Math.ceil((t-g.anchor)*g.bpm/60-1e-9)*60/g.bpm;
function windowStats(c,start,end){
 const a=Math.max(0,Math.floor(start/c.hopSeconds)),b=Math.min(c.rmsDb.length,Math.ceil(end/c.hopSeconds));
 let audible=0,power=0,relative=0,count=0;
 for(let i=a;i<b;i++){const db=c.rmsDb[i];if(db>-65&&db>c.referenceDb-24)audible++;power+=10**(db/10);relative+=Math.max(-48,c.relativeDb[i]);count++;}
 return count?{audible:audible/count,rmsDb:10*Math.log10(Math.max(1e-10,power/count)),relative:relative/count}:null;
}
function candidates(t,start,end,beats,incoming){
 const g=t.grid,c=t.energy,p=60/g.bpm,span=beats*p,first=gridAtOrAfter(start,g),last=Math.min(end,t.duration-span-.05);
 if(last<first-1e-8)return [];
 const list=[];
 for(let at=first;at<=last+1e-8;at+=p){
  const s=windowStats(c,at,at+span);if(!s||s.audible<.65)continue;
  // Prefer usable, relatively restrained windows, not silence; favor earlier actionable entry.
  const change=c.changes?.some(x=>x.direction===(incoming?'rise':'fall')&&Math.abs(x.time-at)<=p*2)?1:0;
  const score= -Math.abs(s.relative+8)*.32 + s.audible*3 + change*.65 -(at-first)/(incoming?35:20);
  list.push({at,end:at+span,score,relativeDb:s.relative,rmsDb:s.rmsDb,audible:s.audible});
 }
 return list.sort((a,b)=>b.score-a.score||a.at-b.at).slice(0,12);
}
export function recommendTransition(outgoing,incoming){
 if(!outgoing||!incoming)return unavailable('missing','Load both tracks first.');
 for(const t of [outgoing,incoming]){
  if(t.loading||!t.energy)return unavailable('analysis','Wait for track analysis or reload the track if analysis failed.');
  if(t.energy.silent||!t.energy.rmsDb?.length)return unavailable('silent','One track has no usable audible signal.');
  if(!validGrid(t.grid))return unavailable('grid','Both tracks need a valid beatgrid. Check GRID before continuing.');
  if(!Number.isFinite(t.duration)||t.duration<=0)return unavailable('duration','Invalid track duration.');
  if(t.loopActive||t.scratching||t.cuePreview||Math.abs((t.bend??1)-1)>.001)return unavailable('transport','Release the jog, exit active loops and cue preview before planning.');
 }
 if([outgoing,incoming].some(t=>t.syncPending))return unavailable('sync-armed','SYNC is armed. Click the overview at the current position on that deck to cancel it before planning.');
 if(incoming.playing)return unavailable('incoming-playing','Pause the incoming deck before choosing a new cue point.');
 const tempo=outgoing.tempo??1,targetBpm=outgoing.grid.bpm*tempo,rate=targetBpm/incoming.grid.bpm;
 if(!Number.isFinite(rate)||rate<.84-1e-9||rate>1.16+1e-9)return unavailable('tempo-range',`Matching the outgoing tempo (${targetBpm.toFixed(2)} BPM) would require ${((rate-1)*100).toFixed(2)}% on the incoming deck, outside its ±16% range. Choose another track or adjust the outgoing tempo and recalculate.`);
 const pos=Math.max(0,outgoing.position??0),beat=60/targetBpm;
 // Reserve at least four beats for preparation and two for outgoing end margin.
 const minimum=pos+Math.max(4*60/outgoing.grid.bpm,outgoing.playing?8*tempo:0), preferred=Math.max(minimum,pos+6*tempo);
 const end=Math.min(outgoing.duration-2*60/outgoing.grid.bpm,preferred+45*tempo);
 const warnings=['Estimated constant-tempo grids: verify alignment by ear. No downbeat, phrase, vocal or harmonic analysis is available.','Energy is a relative signal measure, not a measure of perceived loudness or musical compatibility.'];
 if([outgoing,incoming].some(t=>Number.isFinite(t.quality)&&t.quality<.35))warnings.push('At least one estimated grid has weak periodicity. Verify or correct GRID before using this plan.');
 if(Math.abs(rate-1)>.08)warnings.push('Large tempo change: check sound quality and Key Lock before mixing.');
 for(const start of [...new Set([preferred,minimum])])for(const beats of [16,8,4]){
  const o=candidates({...outgoing,duration:outgoing.duration-2*60/outgoing.grid.bpm},start,end,beats,false);
  const i=candidates(incoming,0,Math.min(60,incoming.duration*.5),beats,true);
  if(!o.length||!i.length)continue;
  const a=o[0],b=i[0];
  return {status:'ready',technique:'beat-aligned crossfade',outgoingId:outgoing.id,incomingId:incoming.id,targetBpm,incomingTempoPercent:(rate-1)*100,outgoingTempoPercent:(tempo-1)*100,beats,durationSeconds:beats*beat,outgoingStart:a.at,outgoingEnd:a.end,incomingCue:b.at,incomingEnd:b.end,leadSeconds:(a.at-pos)/tempo,energy:{outgoing:a.relativeDb,incoming:b.relativeDb},warnings:[...warnings,...((a.at-pos)/tempo<6?['Short preparation window: have your hand ready on PLAY before starting the outgoing deck. Longer tracks are easier for practice.']:[])],steps:[{action:'prepare',deck:incoming.id},{action:'match-tempo',deck:incoming.id,percent:(rate-1)*100},{action:'cue',deck:incoming.id,time:b.at},{action:'align-and-start',deck:outgoing.id,time:a.at},{action:'crossfade',from:outgoing.id,to:incoming.id,beats},{action:'finish',deck:outgoing.id,time:a.end}]};
 }
 return unavailable('no-window','No sufficiently audible beat-aligned overlap with preparation time was found. Reposition the outgoing track, or choose a different track.');
}
