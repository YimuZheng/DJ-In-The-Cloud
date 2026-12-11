import {recommendTransition} from './coach-recommendation.js?v=07a9';
// Live demo always uses the two user-loaded recordings. Reserve extra playable time
// for the deliberate late entry, beat-correction demonstration, and final explanation.
export function planLiveDemo(a,b){
 if(!a||!b)return {status:'unavailable',message:'Load a song into each deck before watching the demo.'};
 if(a.loading||b.loading||!a.energy||!b.energy||!a.grid||!b.grid)return {status:'unavailable',message:'Wait for both tracks to finish analysis. If analysis fails, check GRID or reload the file.'};
 if(a.duration<45||b.duration<45)return {status:'unavailable',message:'Choose two tracks at least 45 seconds long for the full live demonstration.'};
 const reset=t=>({...t,position:0,tempo:1,bend:1,playing:false,loopActive:false,scratching:false,cuePreview:false,syncPending:false,duration:t.duration-24});
 const p=recommendTransition(reset(a),reset(b));
 if(p.status!=='ready')return p;
 return {...p, demoStart:Math.max(0,p.outgoingStart-5), demoEntry:p.outgoingStart};
}
