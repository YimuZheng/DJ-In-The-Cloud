import assert from 'node:assert/strict';
import {createGuidance,advanceGuidance,phaseOffsetMs,ALIGN_TOLERANCE_MS,guidedCueSeek} from './coach-guidance.js';
const base={status:'ready',outgoingId:'A',incomingId:'B',outgoingTempoPercent:0,incomingTempoPercent:-100/11,targetBpm:100,outgoingStart:6,outgoingEnd:15.6,incomingCue:0,beats:16};
function setup(reverse=false,duration=144){const from=reverse?'B':'A',to=reverse?'A':'B',p={...base,outgoingId:from,incomingId:to};const s={now:0,cross:50,master:50,monitor:'master'};s[from]={token:1,grid:{bpm:100,anchor:0},tempo:1,bend:1,position:0,level:70,playing:false,duration};s[to]={token:1,grid:{bpm:110,anchor:0},tempo:1,bend:1,position:1,level:70,playing:false,duration};const a=s[from],b=s[to],g=createGuidance(p,s),next=()=>advanceGuidance(g,s),setCross=x=>s.cross=reverse?100-x:x;const tick=(dt=.1)=>{s.now+=dt;if(a.playing)a.position+=dt*a.tempo*a.bend;if(b.playing)b.position+=dt*b.tempo*b.bend;return next()};assert.equal(next().stage,'prepare');setCross(0);assert.equal(next().stage,'tempo');b.tempo=10/11;assert.equal(next().stage,'cue');b.position=0;assert.equal(next().stage,'start-outgoing');a.playing=true;assert.equal(next().stage,'wait');return {s,g,p,a,b,next,setCross,tick};}
function enter(c,late=.12){c.a.position=c.p.outgoingStart+late;c.s.now+=6+late;c.b.playing=true;return c.next();}
function wait(c,sec){let r;for(let i=0;i<Math.round(sec*10);i++)r=c.tick();return r;}
for(const reverse of [false,true]){
 const c=setup(reverse);let r=enter(c);assert.equal(r.stage,'align');assert.ok(r.offset<0);r=wait(c,20);assert.equal(r.stage,'align');assert.ok(c.a.position>c.p.outgoingEnd);
 // Scratch the incoming deck, holding and moving its playhead by more than the old jump threshold.
 c.b.scratching=true;c.b.playing=false;c.b.position+=.6*c.b.tempo;r=c.tick();assert.equal(r.stage,'align');assert.equal(r.releaseJog,c.p.incomingId);r=wait(c,1.5);assert.equal(r.stage,'align');c.b.scratching=false;c.b.playing=true;r=c.tick();assert.equal(r.stage,'align');
 // Simulate direct position nudges until the actual measured phase falls into range.
 for(let i=0;i<60&&r.stage==='align';i++){let offset=phaseOffsetMs(c.a,c.b);c.b.position+=Math.sign(-offset)*.01*c.b.tempo;r=c.tick();}
 assert.equal(r.stage,'aligned');assert.ok(r.remaining>0);r=wait(c,3.2);assert.equal(r.stage,'fade');assert.ok(c.g.fadeStart>c.p.outgoingEnd);
 for(let i=1;i<=96;i++){c.setCross(i/96*100);r=c.tick();}assert.equal(r.stage,'finish');c.a.playing=false;assert.equal(c.next().stage,'complete');assert.equal(c.next().stage,'complete');
}
{const c=setup();let r=enter(c,0);assert.equal(r.stage,'aligned');c.b.bend=1.04;r=c.tick();assert.equal(r.stage,'align');c.b.bend=1;}
{const c=setup();c.a.position=7;c.s.now+=7;let r=c.next();assert.equal(r.stage,'wait');assert.ok(r.retry);assert.ok(r.remaining>=4);}
{const c=setup();enter(c);c.setCross(25);let r=c.tick();assert.equal(r.stage,'align');assert.ok(r.restoreCross);c.setCross(0);assert.equal(c.tick().stage,'align');}
{const c=setup(false,36);enter(c);let r=wait(c,28);assert.equal(r.stage,'recover');assert.equal(r.action,'pause-incoming');c.b.playing=false;assert.equal(c.next().action,'pause-outgoing');c.a.playing=false;c.setCross(30);assert.equal(c.next().action,'restore-cross');c.setCross(0);assert.equal(c.next().action,'rewind');c.a.position=0;assert.equal(c.next().action,'retry');}
for(const [name,change] of [['new track',c=>c.b.token++],['grid edit',c=>c.a.grid.bpm=101],['loop',c=>c.a.loopActive=true],['tempo change',c=>c.a.tempo=1.02],['sync',c=>c.b.syncPending=true]]){const c=setup();change(c);assert.equal(c.next().stage,'replan',name);}
assert.equal(ALIGN_TOLERANCE_MS,35);assert.ok(Math.abs(phaseOffsetMs({grid:{bpm:100,anchor:0},position:6,tempo:1},{grid:{bpm:110,anchor:0},position:.03*10/11,tempo:10/11})-30)<1e-6);
console.log('PASS: both directions, no briefing/confirmation, scratch hold and release, alignment beyond old deadline, automatic fade countdown, bend guard, missed entry, recovery, grid guards, offset sign');

// Long real-song overview: 1 px equals 480 ms, far more than the cue tolerance.
for(const reverse of [false,true]){
 const from=reverse?'B':'A',to=reverse?'A':'B',p={...base,outgoingId:from,incomingId:to,incomingCue:27.342};
 const s={now:0,cross:reverse?100:0,master:50,monitor:'master'};
 s[from]={token:1,grid:{bpm:100,anchor:0},tempo:1,bend:1,position:0,level:70,playing:false,duration:240};
 s[to]={token:1,grid:{bpm:110,anchor:0},tempo:10/11,bend:1,position:0,level:70,playing:false,duration:240};
 const g=createGuidance(p,s),b=s[to]; assert.equal(advanceGuidance(g,s).stage,'cue');
 const target=p.incomingCue/240, click=target+1/500;
 assert.ok(Math.abs(click*240-p.incomingCue)>.045);
 assert.equal(guidedCueSeek(g,to,b,click,500),p.incomingCue);
 assert.equal(guidedCueSeek(g,from,s[from],click,500),click*240);
 assert.equal(guidedCueSeek(null,to,b,click,500),click*240);
 assert.equal(guidedCueSeek(g,to,b,target+11/500,500),(target+11/500)*240);
 b.position=guidedCueSeek(g,to,b,click,500);
 assert.equal(advanceGuidance(g,s).stage,'start-outgoing');
 assert.equal(advanceGuidance(g,s).stage,'start-outgoing');
 s[from].playing=true;assert.equal(advanceGuidance(g,s).stage,'wait');
 assert.equal(guidedCueSeek(g,to,b,click,500),click*240);
}
console.log('PASS: long-track guided cue marker hit area, both directions, normal seek unchanged, cue → start outgoing → countdown');
