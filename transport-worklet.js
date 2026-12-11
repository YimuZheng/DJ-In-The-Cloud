// Optional real-time granular time stretching and bidirectional vinyl scrubbing.
class DeckTransport extends AudioWorkletProcessor {
  static get parameterDescriptors(){return [{name:'rate',defaultValue:1,minValue:.5,maxValue:2,automationRate:'k-rate'}];}
  constructor(options){super();const p=options.processorOptions;this.ch=p.channels;this.length=this.ch[0].length;this.factor=p.sourceRate/sampleRate;this.pos=p.offset*p.sourceRate;this.mode=p.mode;this.loop=p.loop;this.start=p.loopStart*p.sourceRate;this.end=p.loopEnd*p.sourceRate;this.target=this.pos;this.velocity=0;this.hop=1024;this.index=0;this.prev=null;this.grain=null;this.dead=false;this.port.onmessage=({data})=>{if(data.stop)this.dead=true;else if(Number.isFinite(data.target))this.target=Math.max(0,Math.min(this.length-1,data.target));};}
  wrap(x){if(this.loop&&x>=this.end)return this.start+(x-this.start)%(this.end-this.start);return x;}
  read(c,x){x=this.wrap(x);if(x<0||x>=this.length-1)return 0;const i=Math.floor(x),f=x-i,a=this.ch[Math.min(c,this.ch.length-1)];return a[i]*(1-f)+a[i+1]*f;}
  nextGrain(){const nominal=this.pos;this.prev=this.grain;let best=nominal;if(this.prev!==null){let bestScore=-Infinity;for(let delta=-256;delta<=256;delta+=16){const candidate=nominal+delta*this.factor;let xy=0,xx=1e-9,yy=1e-9;for(let j=0;j<this.hop;j+=16){const a=this.read(0,this.prev+(this.hop+j)*this.factor),b=this.read(0,candidate+j*this.factor);xy+=a*b;xx+=a*a;yy+=b*b;}const score=xy/Math.sqrt(xx*yy)-Math.abs(delta)*.00002;if(score>bestScore){bestScore=score;best=candidate;}}}this.grain=best;this.index=0;}
  process(inputs,outputs,params){if(this.dead)return false;const out=outputs[0],rate=params.rate[0];if(!out.length)return true;
    for(let i=0;i<out[0].length;i++){
      if(this.mode==='scratch'){
        const error=this.target-this.pos;const wanted=Math.max(-8*this.factor,Math.min(8*this.factor,error/(sampleRate*.012)));this.velocity+=.04*(wanted-this.velocity);this.pos=Math.max(0,Math.min(this.length-1,this.pos+this.velocity));const amp=Math.min(1,Math.abs(this.velocity)/(.12*this.factor));for(let c=0;c<out.length;c++)out[c][i]=this.read(c,this.pos)*amp;
      }else{
        if(!this.loop&&this.pos>=this.length){this.port.postMessage({ended:true});return false;}
        if(this.grain===null||this.index>=this.hop)this.nextGrain();const j=this.index++,mix=.5-.5*Math.cos(Math.PI*j/this.hop);for(let c=0;c<out.length;c++){const b=this.read(c,this.grain+j*this.factor);out[c][i]=this.prev===null?b:this.read(c,this.prev+(this.hop+j)*this.factor)*(1-mix)+b*mix;}this.pos=this.wrap(this.pos+rate*this.factor);
      }
    }return true;
  }
}
registerProcessor('deck-transport',DeckTransport);
