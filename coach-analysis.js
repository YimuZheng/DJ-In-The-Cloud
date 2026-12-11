// Phase 4.1: descriptive track analysis, not a musical structure classifier.
// RMS is computed across channels in source seconds. No playback gain or EQ is applied.
export function analyzeTrackEnergy(channels, sampleRate) {
  const length=channels[0]?.length||0;
  if(!length||!Number.isFinite(sampleRate)||sampleRate<=0)throw new Error('No valid PCM samples');
  const hop=Math.max(1,Math.ceil(sampleRate*.25),Math.ceil(length/36000));
  const hopSeconds=hop/sampleRate, duration=length/sampleRate;
  const n=Math.ceil(length/hop), power=new Float64Array(n), counts=new Uint32Array(n);
  const used=channels.slice(0,2);
  let sum=0,peak=0;
  for(let k=0;k<n;k++){
    const end=Math.min(length,(k+1)*hop);let p=0;
    for(let i=k*hop;i<end;i++)for(const ch of used){const v=ch[i]||0;p+=v*v;peak=Math.max(peak,Math.abs(v))}
    const count=(end-k*hop)*used.length; counts[k]=count;power[k]=p/Math.max(1,count);sum+=p;
  }
  const db=p=>Math.max(-100,10*Math.log10(Math.max(1e-10,p)));
  const rmsDb=new Float32Array(n), smoothDb=new Float32Array(n);
  const radius=Math.max(1,Math.round(1/hopSeconds));
  for(let k=0;k<n;k++){
    rmsDb[k]=db(power[k]);let p=0,c=0;
    for(let i=Math.max(0,k-radius);i<=Math.min(n-1,k+radius);i++){p+=power[i]*counts[i];c+=counts[i]}
    smoothDb[k]=db(p/Math.max(1,c));
  }
  const sorted=Array.from(smoothDb).sort((a,b)=>a-b), referenceDb=sorted[Math.floor((n-1)*.95)];
  const silent=peak<1e-4;
  const relativeDb=new Float32Array(n);for(let k=0;k<n;k++)relativeDb[k]=silent?-100:Math.min(0,smoothDb[k]-referenceDb);
  // Energy regions are relative to this track's reference, not cross-track loudness or musical section names.
  const label=k=>silent||smoothDb[k]<-65?'very quiet':relativeDb[k]<-12?'low':relativeDb[k]<-5?'moderate':'high';
  const regions=[];let from=0;
  for(let k=1;k<=n;k++)if(k===n||label(k)!==label(from)){regions.push({start:from*hopSeconds,end:Math.min(duration,k*hopSeconds),level:label(from)});from=k}
  // Compare two non-overlapping four-second windows of actual power. Keep only distinct large changes.
  const win=Math.ceil(4/hopSeconds), candidates=[];
  if(!silent){const prefix=[0], weights=[0];for(let k=0;k<n;k++){prefix.push(prefix[k]+power[k]*counts[k]);weights.push(weights[k]+counts[k])}
    const avg=(l,r)=>db((prefix[r]-prefix[l])/Math.max(1,weights[r]-weights[l]));
    for(let k=win;k<=n-win;k++){
      const before=avg(k-win,k),after=avg(k,k+win),delta=after-before;
      if(Math.abs(delta)>=6&&Math.max(before,after)>-55)candidates.push({time:k*hopSeconds,deltaDb:delta,direction:delta>0?'rise':'fall'});
    }
  }
  const changes=[];for(const x of candidates.sort((a,b)=>Math.abs(b.deltaDb)-Math.abs(a.deltaDb))){if(changes.every(y=>Math.abs(x.time-y.time)>=8))changes.push(x);if(changes.length>=12)break}changes.sort((a,b)=>a.time-b.time);
  return {duration,hopSeconds,rmsDb,smoothDb,relativeDb,referenceDb,overallRmsDb:db(sum/(length*used.length)),peakDb:db(peak*peak),silent,regions,changes};
}
