import assert from 'node:assert/strict';
import {planLiveDemo} from './demo-plan.js';
function track(id,bpm,duration=160){const n=Math.ceil(duration*10);return {id,duration,position:0,tempo:1,bend:1,grid:{bpm,anchor:.05},energy:{silent:false,referenceDb:-12,hopSeconds:.1,rmsDb:new Float32Array(n).fill(-12),relativeDb:new Float32Array(n).fill(0),changes:[]}};}
assert.notEqual(planLiveDemo(null,track('B',116)).status,'ready');
assert.notEqual(planLiveDemo(track('A',110,20),track('B',116)).status,'ready');
assert.notEqual(planLiveDemo(track('A',110),track('B',150)).status,'ready');
for(const [x,y] of [[110,116],[116,110],[110,110]]){const a=track('A',x),b=track('B',y);a.position=100;b.playing=true;const p=planLiveDemo(a,b);assert.equal(p.status,'ready');assert.ok(Math.abs(p.incomingTempoPercent-(x/y-1)*100)<1e-8);assert.ok(p.outgoingEnd<=a.duration-24);assert.ok(p.incomingEnd<=b.duration-24);assert.ok(p.demoStart<=p.demoEntry);assert.equal(a.position,100);assert.equal(b.playing,true);}
console.log('PASS: missing, short, incompatible, slower/faster/equal, reserved duration, non-mutating plan');
