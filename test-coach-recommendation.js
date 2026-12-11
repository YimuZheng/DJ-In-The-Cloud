import assert from 'node:assert/strict';
import {analyzeTrackEnergy} from './coach-analysis.js';
import {recommendTransition as plan} from './coach-recommendation.js';
const sr=1000;
function track(id,bpm,duration=60,position=0,amp=.15){const pcm=Float32Array.from({length:duration*sr},(_,i)=>amp*Math.sin(i*.37));return {id,grid:{bpm,anchor:.03},energy:analyzeTrackEnergy([pcm],sr),duration,position,tempo:1,bend:1};}
const A=track('A',100),B=track('B',110);const p=plan(A,B);assert.equal(p.status,'ready');assert.equal(p.beats,16);assert.equal(p.targetBpm,100);assert.ok(Math.abs(p.incomingTempoPercent+9.0909)<.001);assert.ok(Math.abs(p.durationSeconds-9.6)<1e-9);assert.ok(p.outgoingStart>=2.4);assert.ok(p.outgoingEnd<=A.duration-1.2);assert.ok(p.incomingEnd<=B.duration);for(const [t,x] of [[A,p.outgoingStart],[B,p.incomingCue]])assert.ok(Math.abs((x-t.grid.anchor)*t.grid.bpm/60-Math.round((x-t.grid.anchor)*t.grid.bpm/60))<1e-8);
assert.equal(plan(B,A).incomingId,'A');assert.ok(plan({...A,playing:true},B).leadSeconds>=8);assert.equal(plan({...A,tempo:1.05},B).targetBpm,105);
assert.equal(plan(A,null).code,'missing');assert.equal(plan(A,{...B,energy:null}).code,'analysis');assert.equal(plan(A,{...B,grid:null}).code,'grid');assert.equal(plan(A,track('B',150)).code,'tempo-range');assert.equal(plan(A,track('B',110,60,0,0)).code,'silent');assert.equal(plan({...A,position:59},B).code,'no-window');assert.equal(plan({...A,loopActive:true},B).code,'transport');assert.equal(plan(A,{...B,playing:true}).code,'incoming-playing');assert.equal(plan(A,{...B,quality:.1}).warnings.length,4);const short=plan(track('A',100,9),track('B',110,9));assert.equal(short.status,'ready');assert.equal(short.beats,8);assert.equal(plan(A,B).incomingCue,p.incomingCue);
console.log('PASS: valid plan, grid boundaries, tempo, bidirectional, tempo changes, missing, pending, no grid, incompatible, silence, end of track, loop, incoming playing, weak grid, short fallback, deterministic');console.log(JSON.stringify(p,null,2));
assert.ok(p.leadSeconds>=6);
assert.equal(plan(A,{...B,syncPending:true}).code,'sync-armed');
assert.equal(plan({...A,syncPending:true},B).code,'sync-armed');
console.log('PASS: beginner preparation lead, armed-sync guard');
