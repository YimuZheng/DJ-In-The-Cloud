// Phase 4.4. Observational coaching, not a musical quality score.
import {phaseOffsetMs} from './coach-guidance.js?v=07a8';
export const feedbackLimits=Object.freeze({phaseMs:60,fadePoints:15,holdSeconds:.35,maxSampleGap:.25});
const terminal=s=>s==='complete'||s==='replan'||s==='exited';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createFeedback(plan){return {plan,last:null,entry:null,fadeSeconds:0,alignedSeconds:0,trajectorySeconds:0,onTargetSeconds:0,peakPhase:0,peakFade:0,issue:null,pending:null,pendingSeconds:0,events:[],result:null};}
export function observeFeedback(f,s,r){
 if(f.result)return {message:'',report:f.result};
 const p=f.plan,a=s[p.outgoingId],b=s[p.incomingId],now=s.now;
 const previous=f.last,dt=previous&&Number.isFinite(now)?now-previous.now:0;
 const valid=dt>0&&dt<=feedbackLimits.maxSampleGap;
 const cross=p.outgoingId==='A'?s.cross:100-s.cross;
 if(f.entry===null&&previous&&!previous.incomingPlaying&&b?.playing&&['wait','align','fade'].includes(previous.stage)&&a?.playing&&Number.isFinite(a.tempo)&&a.tempo>0){
  f.entry=(a.position-p.outgoingStart)/a.tempo*1000;
 }
 let kind=null,message='';
 if(r.stage==='align'&&Number.isFinite(r.offset)){
  message=`Beatgrid estimate: ${Math.round(Math.abs(r.offset))} ms ${r.offset>0?'ahead':'behind'}. Correct alignment before moving the crossfader.`;
 }
 if(r.stage==='fade'&&a?.playing&&b?.playing&&a.grid&&b.grid){
  const phase=Math.abs(phaseOffsetMs(a,b));
  if(Number.isFinite(phase)){
   if(valid&&previous.stage==='fade'){f.fadeSeconds+=dt;if(phase<=feedbackLimits.phaseMs)f.alignedSeconds+=dt;f.peakPhase=Math.max(f.peakPhase,phase);}
   if(phase>feedbackLimits.phaseMs){kind='phase';message='Correct the beat alignment first. Listen to both tracks before continuing the fade.';}
  }
  // Guidance suppresses the target while phase correction is required. Do not grade that interval.
  if(Number.isFinite(r.target)&&Number.isFinite(cross)){
   const delta=cross-r.target;
   if(valid&&previous.stage==='fade'&&previous.hasTarget){f.trajectorySeconds+=dt;if(Math.abs(delta)<=feedbackLimits.fadePoints)f.onTargetSeconds+=dt;f.peakFade=Math.max(f.peakFade,Math.abs(delta));}
   if(!kind&&Math.abs(delta)>feedbackLimits.fadePoints){kind=delta>0?'fast':'slow';message=delta>0?'Crossfade ahead of the guide. Hold briefly and let the target catch up.':'Crossfade behind the guide. Move gradually toward the incoming deck.';}
  }
 }
 if(kind!==f.pending||!valid){f.pending=kind;f.pendingSeconds=0;}else if(kind)f.pendingSeconds+=dt;
 if(!kind){f.issue=null;}
 else if(f.pendingSeconds>=feedbackLimits.holdSeconds&&f.issue!==kind){f.issue=kind;f.events.push({kind,at:Number.isFinite(now)?now:null});}
 if(r.stage==='fade'&&(!kind||f.issue!==kind))message='';
 f.last={now,stage:r.stage,incomingPlaying:!!b?.playing,hasTarget:Number.isFinite(r.target)};
 if(terminal(r.stage))return {message:'',report:finishFeedback(f,r.stage,r.detail)};
 return {message,report:null};
}
export function finishFeedback(f,outcome,reason=''){
 if(f.result)return f.result;
 const pct=(n,d)=>d>=.5?Math.round(clamp(n/d*100,0,100)):null;
 return f.result={outcome,reason,entryMs:f.entry===null?null:Math.round(f.entry),alignmentPct:pct(f.alignedSeconds,f.fadeSeconds),fadePct:pct(f.onTargetSeconds,f.trajectorySeconds),alignmentSampleSeconds:f.fadeSeconds,trajectorySampleSeconds:f.trajectorySeconds,peakPhaseMs:f.fadeSeconds>=.5?Math.round(f.peakPhase):null,peakFadePoints:f.trajectorySeconds>=.5?Math.round(f.peakFade):null,corrections:Object.fromEntries(['phase','fast','slow'].map(k=>[k,f.events.filter(e=>e.kind===k).length]))};
}
export function recoveryAdvice(reason=''){
 if(/entry|started outside/i.test(reason))return 'Pause the incoming deck, return the crossfader to the outgoing side when safe, and make a new plan with more preparation time.';
 if(/crossfader moved/i.test(reason))return 'Listen and safely isolate the outgoing deck again. Prepare a new plan, then align the beats before fading.';
 if(/fade window|not enough/i.test(reason))return 'Do not rush to catch up. Listen, restore a stable mix manually, and plan a new transition.';
 if(/track or beatgrid|tempo changed|loop|scratch|preview/i.test(reason))return 'Restore stable playback and verify the track, grid and tempo settings before recalculating.';
 return 'Listen to the current mix, restore stable playback manually, and create a new plan when ready.';
}
