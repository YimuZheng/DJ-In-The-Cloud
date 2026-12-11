// Precompute bounded, high-resolution peak envelopes from decoded PCM.
// Bands are visual estimates, not an FFT or the deck's live EQ output.
function filter(sr, hz, highpass=false) {
  const w=2*Math.PI*Math.min(hz,sr*.45)/sr, c=Math.cos(w), alpha=Math.sin(w)/(2*Math.SQRT1_2), a0=1+alpha;
  const b0=(highpass?(1+c):(1-c))/2/a0, b1=(highpass?-(1+c):(1-c))/a0, b2=b0;
  const a1=-2*c/a0, a2=(1-alpha)/a0; let z1=0,z2=0;
  return x=>{const y=b0*x+z1;z1=b1*x-a1*y+z2;z2=b2*x-a2*y;return y};
}
export function analyzeWaveform(channels,sampleRate){
  const length=channels[0]?.length||0;
  if(!length||!sampleRate)throw new Error('No waveform samples');
  // Nominal 2.5 ms buckets; cap at 480,000 for unusually long tracks.
  const hop=Math.max(1,Math.ceil(sampleRate/400),Math.ceil(length/480000));
  const n=Math.ceil(length/hop), peak=new Float32Array(n), low=new Float32Array(n), mid=new Float32Array(n), high=new Float32Array(n);
  for(const data of channels.slice(0,2)){
    const lp=filter(sampleRate,180), hp=filter(sampleRate,2500,true), midHP=filter(sampleRate,180,true),midLP=filter(sampleRate,2500);
    for(let i=0,k=0;i<length;k++){
      const end=Math.min(length,i+hop);let p=peak[k],l=low[k],m=mid[k],h=high[k];
      for(;i<end;i++){const x=data[i]||0;p=Math.max(p,Math.abs(x));l=Math.max(l,Math.abs(lp(x)));m=Math.max(m,Math.abs(midLP(midHP(x))));h=Math.max(h,Math.abs(hp(x)));}
      peak[k]=p;low[k]=l;mid[k]=m;high[k]=h;
    }
  }
  return {hopSeconds:hop/sampleRate,peak,low,mid,high};
}
