// Fixed-tempo beat estimation. No dependencies. Times are in source-audio seconds.
export const mod = (x,n) => ((x%n)+n)%n;
export function analyzeBeats(channels, sampleRate) {
  const length=channels[0]?.length||0, duration=length/sampleRate;
  const hop=Math.round(sampleRate*.01), dt=hop/sampleRate;
  const n=Math.floor(length/hop);
  if(n<500) return {bpm:null,anchor:0,quality:0,reason:'Track shorter than 5 seconds.'};
  const onset=new Float64Array(n), energy=new Float32Array(n), kick=new Float64Array(n);
  let prev=0, prevLow=0, lp=0, prior=0, lastBass=0;
  const alpha=1-Math.exp(-2*Math.PI*160/sampleRate);
  for(let k=0;k<n;k++) {
    let power=0, bass=0, detail=0;
    for(let j=k*hop;j<(k+1)*hop;j++) {
      let v=0, p=0; for(const ch of channels){v+=ch[j];p+=ch[j]*ch[j];}
      v/=channels.length; power+=p/channels.length; lp+=alpha*(v-lp); bass+=lp*lp; detail+=(v-prior)**2; prior=v;
    }
    energy[k]=Math.sqrt(power/hop);
    const broadband=Math.log1p(80*energy[k])+0.25*Math.log1p(300*Math.sqrt(detail/hop));
    const low=Math.log1p(120*Math.sqrt(bass/hop));
    onset[k]=Math.max(0,broadband-prev)*.65+Math.max(0,low-prevLow)*1.35;
    const bassRms=Math.sqrt(bass/hop); kick[k]=Math.max(0,bassRms-lastBass);lastBass=bassRms;
    prev=broadband;prevLow=low;
  }
  // Smoothed positive energy changes for correlation; suppress one-off transients.
  const env=new Float64Array(n); let mean=0, sq=0;
  for(let i=0;i<n;i++) {env[i]=(onset[i]+.65*(onset[i-1]||0)+.65*(onset[i+1]||0))/2.3; mean+=env[i];}
  mean/=n; for(let i=0;i<n;i++){env[i]-=mean;sq+=env[i]**2;}
  if(mean<1e-5||sq/n<1e-7)return {bpm:null,anchor:0,quality:0,reason:'Insufficient rhythmic transients.'};
  const minLag=Math.floor(60/185/dt), maxLag=Math.ceil(60/65/dt), ac=new Float64Array(maxLag*4+3);
  for(let lag=minLag-1;lag<ac.length;lag++) {
    let dot=0,a=0,b=0; for(let i=lag;i<n;i++){const x=env[i],y=env[i-lag];dot+=x*y;a+=x*x;b+=y*y;}
    ac[lag]=dot/Math.sqrt(a*b||1);
  }
  let best=-Infinity,lagBest=0;
  for(let lag=minLag;lag<=maxLag;lag++){
    if(ac[lag]<ac[lag-1]||ac[lag]<ac[lag+1])continue;
    const bpm=60/(lag*dt), priorWeight=Math.exp(-.65*Math.log2(bpm/115)**2);
    const score=(ac[lag]+.85*Math.max(ac[2*lag-1],ac[2*lag],ac[2*lag+1])+.15*ac[3*lag]+.45*Math.max(ac[4*lag-2],ac[4*lag-1],ac[4*lag],ac[4*lag+1],ac[4*lag+2]))*priorWeight;
    if(score>best){best=score;lagBest=lag;}
  }
  if(!lagBest||ac[lagBest]<.13)return {bpm:null,anchor:0,quality:0,reason:'No sufficiently periodic beat found.'};
  const a=ac[lagBest-1], b=ac[lagBest], c=ac[lagBest+1];
  const correction=Math.max(-.5,Math.min(.5,.5*(a-c)/(a-2*b+c||-1)));
  let period=(lagBest+correction)*dt;
  // Refine tempo/phase by maximizing the strength of transients folded onto a beat.
  // Search tightly around the autocorrelation peak; beat accents may be ambiguous.
  const peaks=[];for(let i=1;i<n-1;i++) if(onset[i]>=onset[i-1]&&onset[i]>onset[i+1]&&onset[i]>mean*.7)peaks.push([i*dt,onset[i]]);
  if(onset[0]>mean)peaks.unshift([0,onset[0]]);
  let phase=0, bestPhase=-1, chosen=period;
  const centerBpm=60/period;
  for(let k=-30;k<=30;k++){
    const p=60/(centerBpm+k*.025), bins=64, hist=new Float64Array(bins);
    for(const [t,w] of peaks){const f=mod(t,p)/p*bins, i=Math.floor(f), r=f-i;hist[i%bins]+=w*(1-r);hist[(i+1)%bins]+=w*r;}
    for(let j=0;j<bins;j++){
      const s=hist[j]+.7*(hist[(j+1)%bins]+hist[(j+bins-1)%bins])+.25*(hist[(j+2)%bins]+hist[(j+bins-2)%bins]);
      if(s>bestPhase){bestPhase=s;phase=j/bins*p;chosen=p;}
    }
  }
  period=chosen;
  // Use low-frequency attacks to select beat phase rather than an offbeat hi-hat.
  const bins=64,hist=new Float64Array(bins);
  for(let i=0;i<n;i++) {const f=mod(i*dt,period)/period*bins,j=Math.floor(f),r=f-j;const w=kick[i]**1.5;hist[j]+=w*(1-r);hist[(j+1)%bins]+=w*r;}
  let max=0; for(let j=0;j<bins;j++){const s=hist[j]+.7*(hist[(j+1)%bins]+hist[(j+bins-1)%bins]);if(s>max){max=s;phase=j/bins*period;}}
  // Half-beat ambiguity: prefer a strong opening attack when it supports either grid.
  // This is a heuristic, not downbeat detection; sparse intros may need manual correction.
  const opening=Math.min(n,Math.round(3/dt));let strongest=0;
  for(let i=0;i<opening;i++)strongest=Math.max(strongest,kick[i]);
  const first=kick.findIndex((v,i)=>i<opening&&v>=strongest*.5&&v>1e-5);
  if(first>=0){const t=first*dt;const diff=mod(t-phase+period/2,period)-period/2;
    if(Math.abs(Math.abs(diff)-period/2)<.035)phase=mod(phase+period/2,period);
  }
  // Filter/envelope frame latency is approximate; leave manual grid correction available.
  return {bpm:Math.round(60/period*100)/100,anchor:Math.round(phase*1000)/1000,quality:Math.round(Math.max(0,Math.min(1,b))*100)/100,reason:'Estimated constant-tempo grid.'};
}
export function beatPhase(position, grid){return mod((position-grid.anchor)*grid.bpm/60,1);}
// Find the nearest in-bounds point on the destination grid with reference phase.
export function alignedPosition(position, duration, grid, phase){
  const p=60/grid.bpm, origin=grid.anchor+phase*p;
  const min=Math.ceil((0-origin)/p),max=Math.floor((Math.max(0,duration-.001)-origin)/p);
  if(min>max)return null;
  return origin+Math.max(min,Math.min(max,Math.round((position-origin)/p)))*p;
}
