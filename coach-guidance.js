// Read-only, action-driven beginner guidance. Positions are source seconds.
// Planned entry is a target, never a deadline for learning. No audio/control writes.
export const ALIGN_TOLERANCE_MS=35;
// A deliberate click near the displayed recommendation selects that exact source time.
// This is a guided-only target hit area, not global beat snapping or automatic transport.
export function guidedCueSeek(session,deckId,track,clickFraction,widthPx){
 const raw=clamp(clickFraction,0,1)*track.duration;
 if(session?.stage!=='cue'||session.plan.incomingId!==deckId||track.playing||track.scratching||!Number.isFinite(widthPx)||widthPx<=0)return raw;
 const target=session.plan.incomingCue;
 if(!Number.isFinite(target)||target<0||target>track.duration)return raw;
 return Math.abs(clickFraction-target/track.duration)*widthPx<=10?target:raw;
}

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const time=t=>`${Math.floor(Math.max(0,t)/60)}:${(Math.max(0,t)%60).toFixed(2).padStart(5,'0')}`;
const bpm=t=>t.grid.bpm*t.tempo;
const phase=t=>(t.position-t.grid.anchor)*t.grid.bpm/60;
export function phaseOffsetMs(a,b){const period=60/bpm(a);const delta=phase(b)-phase(a);return (((delta+.5)%1+1)%1-.5)*period*1000;}
export function createGuidance(plan,snapshot){
 if(plan?.status!=='ready')throw Error('A ready transition plan is required.');
 const a=snapshot[plan.outgoingId],b=snapshot[plan.incomingId];
 if(!a?.grid||!b?.grid)throw Error('Both beatgrids are required.');
 return {plan,stage:'prepare',grid:[a,b].map(t=>({token:t.token,bpm:t.grid.bpm,anchor:t.grid.anchor})),previous:null,briefed:false,fadeReady:false,recovery:null,entryScheduled:false,entryRetries:0};
}
// Explicit acknowledgment is only for reading/being ready, not for verifying a control action.
export function acknowledgeGuidance(session){
 if(session.stage==='brief')session.briefed=true;
 if(session.stage==='aligned')session.fadeReady=true;
}
const available=t=>Math.max(0,(t.duration-t.position)/t.tempo);
const nextGrid=(t,lead)=>t.grid.anchor+Math.ceil((t.position+lead*t.tempo-t.grid.anchor)*t.grid.bpm/60-1e-9)*60/t.grid.bpm;
export function advanceGuidance(session,snapshot){
 const p=session.plan,from=p.outgoingId,to=p.incomingId,a=snapshot[from],b=snapshot[to];
 const say=(stage,title,detail,extra={})=>{session.stage=stage;return {stage,title,detail,...extra}};
 const stop=msg=>say('replan','Recalculate the transition',msg+' Check the tracks and make a new plan.');
 const terminal=r=>{session.result=r;return r};
 if(session.stage==='replan'||session.stage==='complete')return session.result;
 if(!a?.grid||!b?.grid||[a,b].some((t,i)=>t.token!==session.grid[i].token||Math.abs(t.grid.bpm-session.grid[i].bpm)>1e-6||Math.abs(t.grid.anchor-session.grid[i].anchor)>1e-6))return terminal(stop('A track or beatgrid changed.'));
 if([a,b].some(t=>t.syncPending))return terminal(stop('SYNC was armed during manual practice.'));
 if([a,b].some(t=>t.loopActive||t.cuePreview))return terminal(stop('A loop or cue preview interrupted the planned timing.'));
 // Scratch temporarily pauses normal playback. Wait for release before judging phase or jumps.
 if(['align','aligned','fade'].includes(session.stage)&&(a.scratching||b.scratching)){session.previous=null;session.alignedAt=null;return say(session.stage==='fade'?'fade':'align',`Release Deck ${a.scratching?from:to} jog wheel`,'The inner disc scratches and temporarily interrupts normal playback. Release it to resume; the coach will check alignment again.',{releaseJog:a.scratching?from:to});}
 if(a.scratching||b.scratching){session.previous=null;return say(session.stage,'Release the jog wheel','Release the disc before continuing preparation.',{releaseJog:a.scratching?from:to});}
 if(Math.abs(a.tempo-(1+p.outgoingTempoPercent/100))>.0011)return terminal(stop('The outgoing tempo changed.'));
 const incomingTempoOK=Math.abs(bpm(b)-p.targetBpm)<=.15;
 const cross=from==='A'?snapshot.cross:100-snapshot.cross;
 const beat=60/p.targetBpm, startTolerance=Math.min(.30,beat*.5),cueTolerance=.045;
 const minFade=4*beat, endMargin=beat;
 const recover=(reason)=>{session.recovery??=reason;session.previous=null;return recoveryStep();};
 function recoveryStep(){
  const reason=session.recovery;
  // Let the user restore the practice manually. No abrupt automatic jump or volume change.
  if(b.playing)return say('recover',`Pause Deck ${to}`,`Pause the incoming track to restart practice.`,{action:'pause-incoming',reason});
  if(a.playing)return say('recover',`Pause Deck ${from}`,`Pause the outgoing track. Both tracks will then be stopped.`,{action:'pause-outgoing',reason});
  if(cross>2)return say('recover',`Return crossfader to ${from}`,`Move the crossfader fully to the original outgoing side.`,{action:'restore-cross',reason});
  if(a.position>.25)return say('recover',`Return Deck ${from} to the start`,`Click near the far left of the small track waveform while paused.`,{action:'rewind',reason});
  return say('recover','Ready for another try','Both tracks are paused and the outgoing track is near the start. Choose Try again to calculate a fresh practice plan.',{action:'retry',reason});
 }
 if(session.recovery)return recoveryStep();
 // Use the selected candidate when still viable; otherwise choose a future beat.
 // Timing is flexible: a missed entry gets another countdown rather than a failure.
 const scheduleEntry=(lead,force=false)=>{
  let t=p.outgoingStart;
  if(force||!Number.isFinite(t)||t<a.position+lead*a.tempo-1e-6||t>a.duration-(minFade+endMargin)*a.tempo)t=nextGrid(a,lead);
  if(t>a.duration-(minFade+endMargin)*a.tempo+1e-6)return false;
  p.outgoingStart=t;session.entryScheduled=true;return true;
 };
 const setupStages=['prepare','tempo','cue','brief','start-outgoing','wait'];
 if(setupStages.includes(session.stage)){
  if(b.playing){
   if(session.stage!=='wait'||!a.playing||Math.abs((b.position-p.incomingCue)/b.tempo)>startTolerance+.20||!incomingTempoOK||cross>2)return recover('The incoming track started before preparation was complete. You can try again.');
   // Entry timing is measured by feedback, but a small (or larger) human timing error is not a failure.
   session.stage='align';session.entryErrorMs=(a.position-p.outgoingStart)/a.tempo*1000;
  }else{
   if(cross>2||a.level<5||b.level<5||snapshot.master<5||snapshot.monitor==='cue')return say('prepare','Prepare the mix',`Set crossfader fully to ${from}, both channel levels to a usable position, and master monitoring on. Check levels by ear.`);
   // Preparation/reading must not consume the song while a beginner learns.
   if(a.playing&&!['wait','start-outgoing'].includes(session.stage))return say('prepare',`Pause Deck ${from}`,`Pause the outgoing track so you can prepare without a countdown.`,{action:'pause-outgoing'});
   if(!incomingTempoOK)return say('tempo',`Match Deck ${to} tempo`,`Set TEMPO to ${p.incomingTempoPercent.toFixed(1)}% (target ${p.targetBpm.toFixed(1)} BPM).`);
   if(Math.abs(b.position-p.incomingCue)>cueTolerance)return say('cue',`Position Deck ${to}`,`Keep it paused. Click its overview near ${time(p.incomingCue)} and fine-tune with the jog keys.`);
   
   if(!a.playing){
    if(!session.entryScheduled&&!scheduleEntry(6)&&!scheduleEntry(Math.max(2,4*beat),true))return recover('There is not enough music left for an entry countdown and a blend.');
    return say('start-outgoing',`Play Deck ${from}`,`Keep Deck ${to} paused at ${time(p.incomingCue)}. The entry countdown starts with playback.`);
   }
   let remain=(p.outgoingStart-a.position)/a.tempo;
   if(remain < -startTolerance){
    if(!scheduleEntry(4,true))return recover('The song is nearing its end. There is no room for another entry and blend.');
    session.entryRetries++;remain=(p.outgoingStart-a.position)/a.tempo;
   }
   return say('wait',remain<=.12?`Play Deck ${to} now`:`Get ready to play Deck ${to}`,`Entry at ${time(p.outgoingStart)} on Deck ${from}. Keep the crossfader on ${from}.`,{remaining:Math.max(0,remain),retry:session.entryRetries>0});
  }
 }
 if(!incomingTempoOK)return recover('The incoming tempo changed. Prepare the tracks again.');
 if(session.stage==='finish'){
  if(!b.playing||cross<98||b.level<5||snapshot.master<5||snapshot.monitor==='cue')return recover('The incoming deck is no longer the audible destination.');
  if(!a.playing)return terminal(say('complete','Transition complete',`Deck ${to} is playing and the crossfader is at its side. Listen to confirm the result; this is not a sound-quality assessment.`));
  return say('finish',`Pause Deck ${from}`,`Keep Deck ${to} playing. The crossfader is already at ${to}.`);
 }
 if(!a.playing||!b.playing)return recover('A deck stopped before the transition was complete.');
 if(a.level<5||b.level<5||snapshot.master<5||snapshot.monitor==='cue')return recover('A channel or master level / monitoring setting changed.');
 if(session.previous){const old=session.previous,elapsed=Math.max(0,snapshot.now-old.now);if(elapsed<=.75&&(Math.abs(a.position-old.positions[0]-elapsed*a.tempo)>.35||(session.stage==='fade'&&Math.abs(b.position-old.positions[1]-elapsed*b.tempo)>.35)))return recover('A large playback jump changed the practice position.');}
 session.previous={now:snapshot.now,positions:[a.position,b.position]};
 const offset=phaseOffsetMs(a,b),room=Math.min(available(a),available(b));
 if(session.stage==='align'||session.stage==='aligned'){
  if(room<minFade+endMargin)return recover('You can take your time aligning, but one track is now too close to its end to complete a blend.');
  if(cross>2&&session.stage!=='aligned'){session.alignedAt=null;return say('align','Keep the incoming track isolated',`Move the crossfader fully to ${from} before blending.`,{restoreCross:true});}
  if(Math.abs(offset)>ALIGN_TOLERANCE_MS||Math.abs((b.bend??1)-1)>.001||Math.abs((a.bend??1)-1)>.001){session.alignedAt=null;return say('align',`Align Deck ${to}`,`${Math.abs(offset).toFixed(0)} ms estimated ${offset>0?'ahead':'behind'}; nudge ${offset>0?'backward':'forward'}. Keep the crossfader on ${from}.`,{offset});}
  session.alignedAt??=snapshot.now;
  const countdown=Math.min(3,Math.max(0,room-minFade-endMargin));
  const remaining=Math.max(0,countdown-(snapshot.now-session.alignedAt));
  if(remaining>0&&cross<=2)return say('aligned','Beats aligned',`Follow the moving green crossfader target from ${from} toward ${to} when the countdown ends.`,{offset,remaining});
  // Start a NEW fade at the current positions, never inherit the entry window's end.
  const beats=[16,8,4].find(n=>n<=p.beats&&n*beat+endMargin<=room+1e-6);
  if(!beats)return recover('There is not enough music left for a blend.');
  session.fadeStart=a.position;session.fadeEnd=a.position+beats*beat*a.tempo;session.fadeBeats=beats;session.stage='fade';
 }
 if(session.stage==='fade'){
  const untilEnd=(session.fadeEnd-a.position)/a.tempo;
  if(cross>=98&&untilEnd<=.25)return say('finish',`Pause Deck ${from}`,`Keep Deck ${to} playing. The crossfader is at ${to}.`);
  if(room<.35)return recover('A track is about to end before the crossfade is complete.');
  if(Math.abs(offset)>60)return say('fade',`Correct Deck ${to} alignment`,`${Math.abs(offset).toFixed(0)} ms estimated ${offset>0?'ahead':'behind'}. Nudge ${offset>0?'backward':'forward'} while listening.`,{offset});
  const target=clamp((a.position-session.fadeStart)/Math.max(.001,session.fadeEnd-session.fadeStart)*100,0,100);
  return say('fade',`Move crossfader toward ${to}`,`Aim for ${Math.round(target)}% toward ${to}; current ${Math.round(cross)}%. Listen for clashes and level.`,{target,actual:cross,remaining:Math.max(0,untilEnd),late:untilEnd<0,beats:session.fadeBeats});
 }
 return terminal(stop('Guidance state unavailable.'));
}
